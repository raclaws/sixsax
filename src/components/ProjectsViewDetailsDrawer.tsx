import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  PRIORITY_META,
  PROJECT_HEALTH_META,
} from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import {
  IssuePriority,
  ProjectFilterRule,
  ProjectHealth,
  ProjectStatus,
} from '../types/issue';
import { DetailsDrawer, DetailsDrawerTab } from './DetailsDrawer';
import {
  PriorityIcon,
  ProjectHealthIcon,
  ProjectStatusIcon,
} from './Icons';
import { ProjectBadge } from './ui/ProjectIconPicker';

const PRIORITY_ORDER: IssuePriority[] = ['urgent', 'high', 'medium', 'low', 'none'];
const PRIORITY_BAR_COLOR: Record<IssuePriority, string> = {
  urgent: '#F87171',
  high: '#FB923C',
  medium: '#FBBF24',
  low: '#60A5FA',
  none: '#8B8E98',
};

type RollupTab = 'health' | 'statuses' | 'priorities' | 'labels' | 'domains';

const BASE_TABS: DetailsDrawerTab[] = [
  { id: 'health', label: 'Health' },
  { id: 'statuses', label: 'Statuses' },
  { id: 'priorities', label: 'Priorities' },
  { id: 'labels', label: 'Labels' },
];

const HEALTH_ORDER: (ProjectHealth | 'none')[] = [
  'on_track',
  'at_risk',
  'off_track',
  'none',
];

interface RollupRow {
  key: string;
  label: string;
  count: number;
  field: ProjectFilterRule['field'];
  value: string;
  barColor: string;
  icon?: React.ReactNode;
  dotColor?: string;
}

export const ProjectsViewDetailsDrawer = observer(
  function ProjectsViewDetailsDrawer() {
    const [tab, setTab] = useState<RollupTab>('health');
    const multiDomain = workspaceStore.domains.length > 1;
    const tabs: DetailsDrawerTab[] = multiDomain
      ? [...BASE_TABS, { id: 'domains', label: 'Domains' }]
      : BASE_TABS;
    const effectiveTab: RollupTab =
      tab === 'domains' && !multiDomain ? 'health' : tab;
    const projects = workspaceStore.filteredProjects;
    const total = projects.length;

    const isRuleActive = (field: ProjectFilterRule['field'], value: string) =>
      workspaceStore.activeProjectFilters.some(
        (r) => r.field === field && r.operator === 'is' && r.value === value
      );

    const toggleFilter = (field: ProjectFilterRule['field'], value: string) => {
      const existing = workspaceStore.activeProjectFilters.find(
        (r) => r.field === field && r.operator === 'is' && r.value === value
      );
      if (existing) {
        workspaceStore.removeProjectFilter(existing.id);
      } else {
        workspaceStore.addProjectFilter({ field, operator: 'is', value });
      }
    };

    let rows: RollupRow[] = [];

    if (effectiveTab === 'health') {
      const counts = new Map<ProjectHealth | 'none', number>();
      for (const p of projects) {
        const key = p.health ?? 'none';
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      rows = HEALTH_ORDER.map((h) => ({
        key: `health:${h}`,
        label: h === 'none' ? 'No update' : PROJECT_HEALTH_META[h].label,
        count: counts.get(h) ?? 0,
        field: 'health' as const,
        value: h,
        barColor: h === 'none' ? '#8B8E98' : PROJECT_HEALTH_META[h].color,
        icon: (
          <ProjectHealthIcon
            health={h === 'none' ? null : h}
            className="w-3.5 h-3.5 shrink-0"
          />
        ),
      }));
    } else if (effectiveTab === 'domains') {
      const counts = new Map<string, number>();
      for (const p of projects) {
        const domId = p.domainId ?? workspaceStore.defaultDomainId;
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
    } else if (effectiveTab === 'statuses') {
      const counts = new Map<ProjectStatus, number>();
      for (const p of projects) {
        counts.set(p.status, (counts.get(p.status) ?? 0) + 1);
      }
      rows = workspaceStore.orderedProjectStatuses
        .map((st) => ({
          key: `status:${st.id}`,
          label: st.name,
          count: counts.get(st.id) ?? 0,
          field: 'status' as const,
          value: st.id,
          barColor: st.color,
          icon: (
            <ProjectStatusIcon
              status={st.id}
              category={st.category}
              color={st.color}
              className="w-3.5 h-3.5 shrink-0"
            />
          ),
        }))
        .filter((r) => r.count > 0 || isRuleActive(r.field, r.value));
    } else if (effectiveTab === 'priorities') {
      const counts = new Map<IssuePriority, number>();
      for (const p of projects) {
        counts.set(p.priority, (counts.get(p.priority) ?? 0) + 1);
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
    } else {
      const counts = new Map<string, number>();
      let noLabel = 0;
      for (const p of projects) {
        if (p.labels.length === 0) {
          noLabel += 1;
        } else {
          for (const lblId of p.labels) {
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

    const totalMilestones = projects.reduce(
      (sum, p) => sum + p.milestones.length,
      0
    );
    const doneMilestones = projects.reduce(
      (sum, p) => sum + p.milestones.filter((m) => m.completed).length,
      0
    );

    return (
      <DetailsDrawer
        title="Details"
        ariaLabel="Projects details"
        subtitle={String(total)}
        onClose={() => workspaceStore.toggleProjectsDetailsDrawer()}
        closeLabel="Hide projects details"
        tabs={tabs}
        activeTab={effectiveTab}
        onTabChange={(id) => setTab(id as RollupTab)}
        footer={
          total > 0 ? (
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-muted">
              <span>{total} projects</span>
              <span>
                {doneMilestones}/{totalMilestones} milestones done
              </span>
            </div>
          ) : undefined
        }
      >
        {rows.length === 0 ? (
          <p className="text-[12px] text-muted py-6 text-center">
            No projects match current filters.
          </p>
        ) : (
          <div className="space-y-1">
            <div className="px-1 pb-1.5 text-[11px] text-muted">
              Click a row to filter projects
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
  }
);
