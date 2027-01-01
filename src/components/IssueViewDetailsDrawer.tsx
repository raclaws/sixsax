import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import { PRIORITY_META } from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import { FilterRule, IssuePriority } from '../types/issue';
import { DetailsDrawer, DetailsDrawerTab } from './DetailsDrawer';
import { PriorityIcon, StatusIcon } from './Icons';
import { ProjectBadge } from './ui/ProjectIconPicker';

const PRIORITY_ORDER: IssuePriority[] = ['urgent', 'high', 'medium', 'low', 'none'];
const PRIORITY_BAR_COLOR: Record<IssuePriority, string> = {
  urgent: '#F87171',
  high: '#FB923C',
  medium: '#FBBF24',
  low: '#60A5FA',
  none: '#8B8E98',
};

type RollupTab = 'labels' | 'priorities' | 'projects' | 'statuses' | 'domains';

const BASE_TABS: DetailsDrawerTab[] = [
  { id: 'labels', label: 'Labels' },
  { id: 'priorities', label: 'Priorities' },
  { id: 'projects', label: 'Projects' },
  { id: 'statuses', label: 'Statuses' },
];

interface RollupRow {
  key: string;
  label: string;
  count: number;
  field: FilterRule['field'];
  value: string;
  barColor: string;
  icon?: React.ReactNode;
  dotColor?: string;
}

export const IssueViewDetailsDrawer = observer(function IssueViewDetailsDrawer() {
  const [tab, setTab] = useState<RollupTab>('statuses');
  const multiDomain = workspaceStore.domains.length > 1;
  const tabs: DetailsDrawerTab[] = multiDomain
    ? [...BASE_TABS, { id: 'domains', label: 'Domains' }]
    : BASE_TABS;
  const effectiveTab: RollupTab =
    tab === 'domains' && !multiDomain ? 'statuses' : tab;
  const issues = workspaceStore.filteredIssues;
  const total = issues.length;

  const isRuleActive = (field: FilterRule['field'], value: string) =>
    workspaceStore.activeFilters.some(
      (r) => r.field === field && r.operator === 'is' && r.value === value
    );

  const toggleFilter = (field: FilterRule['field'], value: string) => {
    const existing = workspaceStore.activeFilters.find(
      (r) => r.field === field && r.operator === 'is' && r.value === value
    );
    if (existing) {
      workspaceStore.removeFilterRule(existing.id);
    } else {
      workspaceStore.addFilterRule({ field, operator: 'is', value });
    }
  };

  let rows: RollupRow[] = [];

  if (effectiveTab === 'statuses') {
    const counts = new Map<string, number>();
    for (const issue of issues) {
      counts.set(issue.status, (counts.get(issue.status) ?? 0) + 1);
    }
    rows = workspaceStore.workflowStates
      .map((s) => ({
        key: `status:${s.id}`,
        label: s.name,
        count: counts.get(s.id) ?? 0,
        field: 'status' as const,
        value: s.id,
        barColor: s.color,
        icon: (
          <StatusIcon
            status={s.id}
            category={s.category}
            color={s.color}
            startedProgress={workspaceStore.getStartedProgress(s.id)}
            className="w-3.5 h-3.5 shrink-0"
          />
        ),
      }))
      .filter((r) => r.count > 0 || isRuleActive(r.field, r.value));
  } else if (effectiveTab === 'domains') {
    const counts = new Map<string, number>();
    for (const issue of issues) {
      const domId = issue.domainId || workspaceStore.defaultDomainId;
      counts.set(domId, (counts.get(domId) ?? 0) + 1);
    }
    rows = workspaceStore.orderedDomains
      .map((d) => ({
        key: `domain:${d.id}`,
        label: `${d.name} (${d.key})`,
        count: counts.get(d.id) ?? 0,
        field: 'domain' as const,
        value: d.id,
        barColor: d.color,
        icon: (
          <ProjectBadge
            color={d.color}
            icon={d.icon}
            fallbackKey={d.id}
            size="xs"
          />
        ),
      }))
      .filter((r) => r.count > 0 || isRuleActive(r.field, r.value));
  } else if (effectiveTab === 'priorities') {
    const counts = new Map<IssuePriority, number>();
    for (const issue of issues) {
      counts.set(issue.priority, (counts.get(issue.priority) ?? 0) + 1);
    }
    rows = PRIORITY_ORDER.map((pr) => ({
      key: `priority:${pr}`,
      label: PRIORITY_META[pr].label,
      count: counts.get(pr) ?? 0,
      field: 'priority' as const,
      value: pr,
      barColor: PRIORITY_BAR_COLOR[pr],
      icon: <PriorityIcon priority={pr} className="w-3.5 h-3.5 shrink-0" />,
    })).filter((r) => r.count > 0 || isRuleActive(r.field, r.value));
  } else if (effectiveTab === 'projects') {
    const counts = new Map<string, number>();
    let noProject = 0;
    for (const issue of issues) {
      if (issue.projectId && workspaceStore.projectsById.has(issue.projectId)) {
        counts.set(issue.projectId, (counts.get(issue.projectId) ?? 0) + 1);
      } else {
        noProject += 1;
      }
    }
    const projRows: RollupRow[] = Array.from(counts.entries())
      .map(([projId, count]) => {
        const proj = workspaceStore.projectsById.get(projId);
        return {
          key: `project:${projId}`,
          label: proj?.name ?? projId,
          count,
          field: 'project' as const,
          value: projId,
          barColor: proj?.color ?? '#5E6AD2',
          dotColor: proj?.color ?? '#5E6AD2',
        };
      })
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    if (noProject > 0 || isRuleActive('project', 'none')) {
      projRows.push({
        key: 'project:none',
        label: 'No project',
        count: noProject,
        field: 'project',
        value: 'none',
        barColor: '#8B8E98',
        dotColor: '#8B8E98',
      });
    }
    rows = projRows;
  } else {
    const counts = new Map<string, number>();
    let noLabel = 0;
    for (const issue of issues) {
      if (issue.labels.length === 0) {
        noLabel += 1;
      } else {
        for (const lblId of issue.labels) {
          counts.set(lblId, (counts.get(lblId) ?? 0) + 1);
        }
      }
    }
    const lblRows: RollupRow[] = Array.from(counts.entries())
      .map(([lblId, count]) => {
        const lbl = workspaceStore.labelsById.get(lblId);
        return {
          key: `label:${lblId}`,
          label: lbl?.name ?? lblId,
          count,
          field: 'label' as const,
          value: lblId,
          barColor: lbl?.color ?? '#5E6AD2',
          dotColor: lbl?.color ?? '#5E6AD2',
        };
      })
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    if (noLabel > 0 || isRuleActive('label', 'none')) {
      lblRows.push({
        key: 'label:none',
        label: 'No label',
        count: noLabel,
        field: 'label',
        value: 'none',
        barColor: '#8B8E98',
        dotColor: '#8B8E98',
      });
    }
    rows = lblRows;
  }

  let completedCount = 0;
  let overdueCount = 0;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();
  for (const issue of issues) {
    const cat = workspaceStore.getStatusDef(issue.status).category;
    if (cat === 'completed' || cat === 'canceled') {
      completedCount += 1;
    } else if (issue.dueDate !== null && issue.dueDate < todayMs) {
      overdueCount += 1;
    }
  }
  const openCount = total - completedCount;

  return (
    <DetailsDrawer
      title="Details"
      ariaLabel="View details"
      subtitle={String(total)}
      onClose={() => workspaceStore.toggleIssueDetailsDrawer()}
      closeLabel="Hide view details"
      tabs={tabs}
      activeTab={effectiveTab}
      onTabChange={(id) => setTab(id as RollupTab)}
      footer={
        total > 0 ? (
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-muted">
            <span>
              {openCount} open · {completedCount} closed
            </span>
            {overdueCount > 0 && (
              <span className="text-red-400">{overdueCount} overdue</span>
            )}
          </div>
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <p className="text-[12px] text-muted py-6 text-center">
          No issues in this view yet.
        </p>
      ) : (
        <div className="space-y-1">
          <div className="px-1 pb-1.5 text-[11px] text-muted">
            Click a row to filter this view
          </div>
          {rows.map((row) => {
            const active = isRuleActive(row.field, row.value);
            const pct = total > 0 ? Math.round((row.count / total) * 100) : 0;
            return (
              <button
                key={row.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleFilter(row.field, row.value)}
                className={`w-full px-2 py-1.5 rounded-[5px] text-left transition-colors cursor-pointer space-y-1.5 ${
                  active
                    ? 'bg-[#5E6AD2]/[0.16] text-zinc-100'
                    : 'hover:bg-white/[0.05] text-zinc-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    {row.icon ?? (
                      <span
                        className="w-2 h-2 rounded-[2px] shrink-0"
                        style={{ backgroundColor: row.dotColor }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-[12px] truncate">{row.label}</span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-muted shrink-0">
                    {row.count}
                  </span>
                </div>
                <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: row.barColor,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </DetailsDrawer>
  );
});
