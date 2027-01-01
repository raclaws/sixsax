import { useEffect, useMemo, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  ArrowLeft,
  Calendar,
  CalendarOff,
  Check,
  ChevronRight,
  CornerDownRight,
  Flag,
  GitMerge,
  Link2,
  Settings2,
} from 'lucide-react';
import {
  ESTIMATE_POINTS,
  PRIORITY_META,
  PROJECT_HEALTH_META,
} from '../data/seed';
import { formatShortDate, workspaceStore } from '../store/workspaceStore';
import {
  IssuePriority,
  PickerMode,
  ProjectStatus,
} from '../types/issue';
import { PriorityIcon, ProjectHealthIcon, ProjectStatusIcon, StatusIcon } from './Icons';
import {
  formatDateWithWeekday,
  parseNaturalDate,
  toLocalDateStr,
} from '../utils/dateParser';
import { CalendarMonthGrid } from './ui/DatePicker';
import { ProjectBadge } from './ui/ProjectIconPicker';
import { SegmentedProgressBar } from './ui/SharedPrimitives';

interface AnchorRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

interface ContextualPickerProps {
  mode: Exclude<PickerMode, null>;
  targetLabel: string;
  targetIds: string[];
  projectTargetId: string | null;
  anchor?: AnchorRect | null;
  embedded?: boolean;
  onBack?: () => void;
  onClose: () => void;
}

function GroupDotsIcon({ color = '#8B8E98' }: { color?: string }) {
  return (
    <svg viewBox="0 0 14 14" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
      <circle cx="7" cy="3" r="1.4" fill={color} />
      <circle cx="3" cy="7" r="1.4" fill={color} />
      <circle cx="11" cy="7" r="1.4" fill={color} />
      <circle cx="7" cy="11" r="1.4" fill={color} />
    </svg>
  );
}

function formatCompactMonthDay(ts: number): string {
  const d = new Date(ts);
  const wds = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mos = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${wds[d.getDay()]}, ${d.getDate()} ${mos[d.getMonth()]}`;
}

interface PickerOption {
  id: string;
  label: string;
  sublabel?: string;
  groupName?: string;
  groupExclusive?: boolean;
  hotkey?: string;
  icon: React.ReactNode;
  isSelected: boolean;
  apply: () => void;
  preview?: () => React.ReactNode;
}

const DAY_MS = 24 * 3600 * 1000;

function endOfDayTimestamp(offsetDays: number): number {
  const d = new Date(Date.now() + offsetDays * DAY_MS);
  d.setHours(23, 59, 59, 0);
  return d.getTime();
}

function daysUntilEndOfWeek(): number {
  const day = new Date().getDay(); // 0=Sun..6=Sat
  return day === 0 ? 0 : 7 - day;
}

export const ContextualPicker = observer(function ContextualPicker({
  mode,
  targetLabel,
  targetIds,
  projectTargetId,
  anchor = null,
  embedded = false,
  onBack,
  onClose,
}: ContextualPickerProps) {
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [relationKind, setRelationKind] = useState<'blocking' | 'blockedBy'>('blocking');
  const [showCalendar, setShowCalendar] = useState(false);
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery('');
    setHighlightIndex(0);
    setShowCalendar(false);
    setExpandedGroupId(null);
    inputRef.current?.focus();
  }, [mode]);

  const singleIssue =
    targetIds.length === 1
      ? workspaceStore.issuesById.get(targetIds[0]) ?? null
      : null;

  const targetProject = projectTargetId
    ? workspaceStore.projectsById.get(projectTargetId) ?? null
    : null;

  const options = useMemo<PickerOption[]>(() => {
    if (mode === 'status') {
      const targetDomainId =
        singleIssue?.domainId ??
        (targetIds.length > 0
          ? workspaceStore.issuesById.get(targetIds[0])?.domainId ??
            workspaceStore.effectiveDomainId
          : workspaceStore.effectiveDomainId);
      let regularHotkeyIdx = 0;
      return workspaceStore.orderedWorkflowStatesForDomain(targetDomainId).map((s) => {
        const autoHotkey =
          s.category === 'triage'
            ? '0'
            : regularHotkeyIdx < 9
              ? String(++regularHotkeyIdx)
              : undefined;
        return {
          id: s.id,
          label: s.name,
          hotkey: s.hotkey ?? autoHotkey,
          icon: (
            <StatusIcon
              status={s.id}
              category={s.category}
              color={s.color}
              startedProgress={workspaceStore.getStartedProgress(s.id)}
              className="w-4 h-4 shrink-0"
            />
          ),
          isSelected: singleIssue?.status === s.id,
          apply: () => {
            workspaceStore.patchIssues(
              targetIds,
              { status: s.id },
              `Set status to ${s.name}`,
              { clearSelection: true }
            );
            onClose();
          },
        };
      });
    }

    if (mode === 'domain' || mode === 'projectDomain') {
      const currentDomainId =
        mode === 'projectDomain'
          ? targetProject?.domainId ?? workspaceStore.defaultDomainId
          : singleIssue?.domainId ?? null;
      return workspaceStore.orderedDomains.map((d, idx) => ({
        id: d.id,
        label: d.name,
        sublabel: d.key,
        hotkey: idx < 9 ? String(idx + 1) : undefined,
        icon: <ProjectBadge color={d.color} icon={d.icon} fallbackKey={d.id} size="xs" />,
        isSelected: currentDomainId === d.id,
        apply: () => {
          if (mode === 'projectDomain' && targetProject) {
            workspaceStore.requestMoveProjectToDomain(targetProject.id, d.id);
          } else {
            workspaceStore.moveIssuesToDomain(targetIds, d.id);
          }
          onClose();
        },
        preview: () => {
          const dCounts = workspaceStore.domainCounts(d.id);
          const dStates = workspaceStore.orderedWorkflowStatesForDomain(d.id);
          return (
            <div className="space-y-3 text-[12px]">
              <div className="flex items-start gap-2.5">
                <ProjectBadge color={d.color} icon={d.icon} fallbackKey={d.id} size="md" className="mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-zinc-100 leading-snug">
                    {d.name}
                  </div>
                  <div className="text-[11px] font-mono text-muted mt-0.5">
                    {d.key}
                    {d.isDefault ? ' · Default' : ''}
                  </div>
                </div>
              </div>
              <div className="border-t border-white/[0.06] pt-2.5 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Issues</span>
                  <span className="font-mono tabular-nums text-zinc-200">{dCounts.issues}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Projects</span>
                  <span className="font-mono tabular-nums text-zinc-200">{dCounts.projects}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Workflow states</span>
                  <span className="font-mono tabular-nums text-zinc-200">{dStates.length}</span>
                </div>
              </div>
              {d.description && (
                <p className="text-[11px] text-zinc-400 leading-relaxed border-t border-white/[0.06] pt-2.5">
                  {d.description}
                </p>
              )}
            </div>
          );
        },
      }));
    }

    if (mode === 'priority') {
      const priorities: IssuePriority[] = ['urgent', 'high', 'medium', 'low', 'none'];
      return priorities.map((p) => ({
        id: p,
        label: PRIORITY_META[p].label,
        hotkey: PRIORITY_META[p].hotkey,
        icon: <PriorityIcon priority={p} className="w-4 h-4" />,
        isSelected: singleIssue?.priority === p,
        apply: () => {
          workspaceStore.patchIssues(
            targetIds,
            { priority: p },
            `Set priority to ${PRIORITY_META[p].label}`
          );
          onClose();
        },
      }));
    }

    if (mode === 'project') {
      return [
        {
          id: 'none',
          label: 'No project',
          hotkey: '0',
          icon: (
            <span className="w-2.5 h-2.5 rounded-[2px] border border-dashed border-zinc-600 shrink-0" />
          ),
          isSelected: singleIssue ? singleIssue.projectId === null : false,
          apply: () => {
            workspaceStore.patchIssues(
              targetIds,
              { projectId: null },
              'Cleared project'
            );
            onClose();
          },
        },
        ...workspaceStore.activeProjects.map((proj, idx) => ({
          id: proj.id,
          label: proj.name,
          hotkey: idx < 9 ? String(idx + 1) : undefined,
          icon: <ProjectBadge color={proj.color} icon={proj.icon} fallbackKey={proj.id} size="xs" />,
          isSelected: singleIssue?.projectId === proj.id,
          apply: () => {
            workspaceStore.patchIssues(
              targetIds,
              { projectId: proj.id },
              `Moved to ${proj.name}`
            );
            onClose();
          },
          preview: () => {
            const stats = workspaceStore.getProjectStats(proj.id);
            const stDef = workspaceStore.getProjectStatusDef(proj.status);
            const projLabels = proj.labels
              .map((lid) => workspaceStore.labelsById.get(lid))
              .filter(Boolean);
            return (
              <div className="space-y-3 text-[12px]">
                <div className="flex items-start gap-2.5">
                  <ProjectBadge color={proj.color} icon={proj.icon} fallbackKey={proj.id} size="md" className="mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-zinc-100 leading-snug">
                      {proj.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 mt-1 text-[11px] text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <ProjectStatusIcon
                          status={proj.status}
                          category={stDef.category}
                          color={stDef.color}
                          className="w-3.5 h-3.5"
                        />
                        <span>{stDef.name}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <PriorityIcon priority={proj.priority} className="w-3 h-3" />
                        <span>{PRIORITY_META[proj.priority].label}</span>
                      </span>
                    </div>
                  </div>
                </div>
                <div className="border-t border-white/[0.06] pt-2.5 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Progress</span>
                    <span className="inline-flex items-center gap-2 font-mono tabular-nums text-zinc-200">
                      <SegmentedProgressBar
                        total={stats.total}
                        done={stats.done}
                        inProgress={stats.inProgress}
                        widthClass="w-16"
                      />
                      <span>
                        {stats.done}/{stats.total} ({stats.progressPct}%)
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Health</span>
                    <span className="inline-flex items-center gap-1.5">
                      <ProjectHealthIcon
                        health={proj.health ?? null}
                        className="w-3 h-3"
                      />
                      <span
                        className={
                          proj.health
                            ? PROJECT_HEALTH_META[proj.health].textClass
                            : 'text-zinc-400'
                        }
                      >
                        {proj.health
                          ? PROJECT_HEALTH_META[proj.health].label
                          : 'No update'}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Target date</span>
                    <span className="font-mono tabular-nums text-zinc-300">
                      {proj.targetDate ? formatShortDate(proj.targetDate) : '—'}
                    </span>
                  </div>
                  {projLabels.length > 0 && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-muted pt-0.5">Labels</span>
                      <div className="flex flex-wrap justify-end gap-1">
                        {projLabels.slice(0, 4).map((l) =>
                          l ? (
                            <span
                              key={l.id}
                              className="inline-flex items-center gap-1 px-1.5 h-5 rounded-[4px] bg-white/[0.05] text-[10px] text-zinc-300"
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-[2px]"
                                style={{ backgroundColor: l.color }}
                              />
                              <span>{l.name}</span>
                            </span>
                          ) : null
                        )}
                      </div>
                    </div>
                  )}
                </div>
                {proj.description && (
                  <p className="text-[11px] text-zinc-400 leading-relaxed border-t border-white/[0.06] pt-2.5 line-clamp-3">
                    {proj.description}
                  </p>
                )}
              </div>
            );
          },
        })),
      ];
    }

    if (mode === 'milestone') {
      const projectId =
        singleIssue?.projectId ??
        (targetIds.length > 0
          ? workspaceStore.issuesById.get(targetIds[0])?.projectId ?? null
          : null);
      const proj = projectId ? workspaceStore.projectsById.get(projectId) : null;
      if (!proj) return [];

      return [
        {
          id: 'none',
          label: 'No milestone',
          hotkey: '0',
          icon: (
            <span className="w-2.5 h-2.5 rounded-[2px] border border-dashed border-zinc-600 shrink-0" />
          ),
          isSelected: singleIssue ? singleIssue.milestoneId === null : false,
          apply: () => {
            workspaceStore.patchIssues(
              targetIds,
              { milestoneId: null },
              'Cleared milestone'
            );
            onClose();
          },
        },
        ...proj.milestones.map((ms, idx) => ({
          id: ms.id,
          label: ms.title,
          sublabel: ms.targetDate ? formatShortDate(ms.targetDate) : undefined,
          hotkey: idx < 9 ? String(idx + 1) : undefined,
          icon: <Flag className="w-3.5 h-3.5 text-[#7C86E8] shrink-0" />,
          isSelected: singleIssue?.milestoneId === ms.id,
          apply: () => {
            workspaceStore.patchIssues(
              targetIds,
              { milestoneId: ms.id },
              `Milestone · ${ms.title}`
            );
            onClose();
          },
          preview: () => {
            const msStats = workspaceStore.getMilestoneStats(proj.id, ms.id);
            return (
              <div className="space-y-3 text-[12px]">
                <div className="flex items-start gap-2">
                  <Flag className="w-4 h-4 text-[#7C86E8] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-zinc-100 leading-snug">
                      {ms.title}
                    </div>
                    <div className="text-[11px] text-muted mt-0.5">
                      {proj.name}
                    </div>
                  </div>
                </div>
                <div className="border-t border-white/[0.06] pt-2.5 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Target date</span>
                    <span className="font-mono tabular-nums text-zinc-200">
                      {ms.targetDate ? formatShortDate(ms.targetDate) : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Progress</span>
                    <span className="inline-flex items-center gap-2 font-mono tabular-nums text-zinc-200">
                      <SegmentedProgressBar
                        total={msStats.total}
                        done={msStats.done}
                        inProgress={msStats.inProgress}
                        widthClass="w-16"
                      />
                      <span>
                        {msStats.total} {msStats.total === 1 ? 'issue' : 'issues'} ·{' '}
                        {msStats.progressPct}%
                      </span>
                    </span>
                  </div>
                </div>
                {ms.description && (
                  <p className="text-[11px] text-zinc-400 leading-relaxed border-t border-white/[0.06] pt-2.5 line-clamp-4">
                    {ms.description}
                  </p>
                )}
              </div>
            );
          },
        })),
      ];
    }

    if (mode === 'estimate') {
      return [
        {
          id: 'none',
          label: 'No estimate',
          hotkey: '0',
          icon: <span className="w-3.5 text-center font-mono text-muted">—</span>,
          isSelected: singleIssue ? singleIssue.estimate === null : false,
          apply: () => {
            workspaceStore.patchIssues(
              targetIds,
              { estimate: null },
              'Cleared estimate'
            );
            onClose();
          },
        },
        ...ESTIMATE_POINTS.map((pts) => ({
          id: String(pts),
          label: `${pts} ${pts === 1 ? 'Point' : 'Points'}`,
          hotkey: String(pts),
          icon: (
            <span className="w-3.5 text-center font-mono text-[11px] text-[#8A94F0]">
              {pts}
            </span>
          ),
          isSelected: singleIssue?.estimate === pts,
          apply: () => {
            workspaceStore.patchIssues(
              targetIds,
              { estimate: pts },
              `Set estimate to ${pts} pts`
            );
            onClose();
          },
        })),
      ];
    }

    if (mode === 'dueDate' || mode === 'projectTargetDate') {
      const currentDateTs =
        mode === 'projectTargetDate'
          ? targetProject?.targetDate ?? null
          : singleIssue?.dueDate ?? null;

      const applyDate = (ts: number | null) => {
        if (mode === 'projectTargetDate' && targetProject) {
          workspaceStore.updateProject(targetProject.id, { targetDate: ts });
          workspaceStore.showToast(
            ts === null
              ? 'Cleared project target date'
              : `Target date · ${formatShortDate(ts)}`,
            false
          );
        } else {
          workspaceStore.patchIssues(
            targetIds,
            { dueDate: ts },
            ts === null ? 'Removed due date' : `Due ${formatShortDate(ts)}`
          );
        }
        onClose();
      };

      const parsed = query.trim() ? parseNaturalDate(query) : null;
      const parsedOption: PickerOption[] = parsed
        ? [
            {
              id: 'parsed-date',
              label: parsed.formatted,
              sublabel: parsed.relative,
              icon: <Calendar className="w-3.5 h-3.5 text-zinc-200 shrink-0" />,
              isSelected: false,
              apply: () => applyDate(parsed.timestamp),
            },
          ]
        : [];

      const removeOption: PickerOption[] =
        currentDateTs !== null
          ? [
              {
                id: 'clear',
                label:
                  mode === 'projectTargetDate'
                    ? 'Clear target date'
                    : 'Remove due date',
                sublabel: formatDateWithWeekday(currentDateTs),
                icon: <CalendarOff className="w-3.5 h-3.5 text-zinc-400 shrink-0" />,
                isSelected: false,
                apply: () => applyDate(null),
              },
            ]
          : [];

      const customOption: PickerOption = {
        id: 'custom-date',
        label: 'Custom...',
        icon: <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />,
        isSelected: false,
        apply: () => setShowCalendar(true),
      };

      const presets = [
        {
          id: 'tomorrow',
          label: 'Tomorrow',
          days: 1,
          sublabel: formatCompactMonthDay(endOfDayTimestamp(1)),
        },
        {
          id: 'eow',
          label: 'End of this week',
          days: Math.max(1, daysUntilEndOfWeek() - 2),
          sublabel: formatDateWithWeekday(
            endOfDayTimestamp(Math.max(1, daysUntilEndOfWeek() - 2))
          ),
        },
        {
          id: 'next_week',
          label: 'In one week',
          days: 7,
          sublabel: formatDateWithWeekday(endOfDayTimestamp(7)),
        },
      ];

      return [
        ...parsedOption,
        ...removeOption,
        customOption,
        ...presets.map((p) => {
          const ts = endOfDayTimestamp(p.days);
          return {
            id: p.id,
            label: p.label,
            sublabel: p.sublabel,
            icon: <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />,
            isSelected: false,
            apply: () => applyDate(ts),
          };
        }),
      ];
    }

    if (mode === 'projectStatus' && targetProject) {
      return workspaceStore.orderedProjectStatuses.map((s, idx) => ({
        id: s.id,
        label: s.name,
        sublabel: s.description,
        hotkey: s.hotkey ?? (idx < 9 ? String(idx + 1) : undefined),
        icon: (
          <ProjectStatusIcon
            status={s.id}
            category={s.category}
            color={s.color}
            className="w-4 h-4"
          />
        ),
        isSelected: targetProject.status === s.id,
        apply: () => {
          workspaceStore.updateProject(targetProject.id, { status: s.id as ProjectStatus });
          onClose();
        },
      }));
    }

    if (mode === 'projectPriority' && targetProject) {
      const priorities: IssuePriority[] = ['urgent', 'high', 'medium', 'low', 'none'];
      return priorities.map((p) => ({
        id: p,
        label: PRIORITY_META[p].label,
        hotkey: PRIORITY_META[p].hotkey,
        icon: <PriorityIcon priority={p} className="w-4 h-4" />,
        isSelected: targetProject.priority === p,
        apply: () => {
          workspaceStore.updateProject(targetProject.id, { priority: p });
          onClose();
        },
      }));
    }

    if (mode === 'parent') {
      const q = query.trim().toLowerCase();
      const targetSet = new Set(targetIds);
      const candidates = workspaceStore.allIssuesSorted
        .filter((cand) => {
          if (targetSet.has(cand.id)) return false;
          if (!targetIds.every((tid) => workspaceStore.canSetParent(tid, cand.id))) {
            return false;
          }
          if (!q) return true;
          return (
            cand.id.toLowerCase().includes(q) ||
            cand.identifier.toLowerCase().includes(q) ||
            cand.title.toLowerCase().includes(q)
          );
        })
        .slice(0, 24);

      const detachOption: PickerOption = {
        id: 'none',
        label: 'No parent (detach)',
        hotkey: '0',
        icon: <CornerDownRight className="w-3.5 h-3.5 text-muted shrink-0" />,
        isSelected: singleIssue ? singleIssue.parentId === null : false,
        apply: () => {
          workspaceStore.setParentIssue(targetIds, null);
          onClose();
        },
      };

      const candidateOptions: PickerOption[] = candidates.map((cand) => ({
        id: cand.id,
        label: cand.title,
        sublabel: cand.identifier,
        icon: (
          <StatusIcon
            status={cand.status}
            category={cand.statusCategory}
            color={cand.statusDef.color}
            startedProgress={workspaceStore.getStartedProgress(cand.status)}
            className="w-3.5 h-3.5 shrink-0"
          />
        ),
        isSelected: singleIssue?.parentId === cand.id,
        apply: () => {
          workspaceStore.setParentIssue(targetIds, cand.id);
          onClose();
        },
        preview: () => {
          const proj = cand.projectId
            ? workspaceStore.projectsById.get(cand.projectId)
            : null;
          const ms =
            proj && cand.milestoneId
              ? proj.milestones.find((m) => m.id === cand.milestoneId)
              : null;
          return (
            <div className="space-y-3 text-[12px]">
              <div>
                <span className="font-mono text-[11px] text-muted">{cand.identifier}</span>
                <div className="text-[14px] font-semibold text-zinc-100 leading-snug mt-0.5">
                  {cand.title}
                </div>
              </div>
              <div className="border-t border-white/[0.06] pt-2.5 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Status</span>
                  <span className="inline-flex items-center gap-1.5 text-zinc-200">
                    <StatusIcon
                      status={cand.status}
                      category={cand.statusCategory}
                      color={cand.statusDef.color}
                      startedProgress={workspaceStore.getStartedProgress(cand.status)}
                      className="w-3.5 h-3.5"
                    />
                    <span>{cand.statusDef.name}</span>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Priority</span>
                  <span className="inline-flex items-center gap-1.5 text-zinc-200">
                    <PriorityIcon priority={cand.priority} className="w-3 h-3" />
                    <span>{PRIORITY_META[cand.priority].label}</span>
                  </span>
                </div>
                {proj && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Project</span>
                    <span className="inline-flex items-center gap-1.5 text-zinc-200 truncate max-w-[180px]">
                      <ProjectBadge color={proj.color} icon={proj.icon} fallbackKey={proj.id} size="xs" />
                      <span className="truncate">{proj.name}</span>
                    </span>
                  </div>
                )}
                {ms && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Milestone</span>
                    <span className="text-zinc-200 truncate max-w-[180px]">{ms.title}</span>
                  </div>
                )}
                {cand.dueDate && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Due date</span>
                    <span className="font-mono tabular-nums text-zinc-200">
                      {formatShortDate(cand.dueDate)}
                    </span>
                  </div>
                )}
              </div>
              {cand.description && (
                <p className="text-[11px] text-zinc-400 leading-relaxed border-t border-white/[0.06] pt-2.5 line-clamp-4">
                  {cand.description}
                </p>
              )}
            </div>
          );
        },
      }));

      return q ? candidateOptions : [detachOption, ...candidateOptions];
    }

    if (mode === 'relation' || mode === 'duplicate') {
      const sourceId = targetIds[0];
      const q = query.trim().toLowerCase();
      const candidates = workspaceStore.allIssuesSorted
        .filter((it) => {
          if (it.id === sourceId) return false;
          if (!q) return true;
          return (
            it.id.toLowerCase().includes(q) ||
            it.identifier.toLowerCase().includes(q) ||
            it.title.toLowerCase().includes(q)
          );
        })
        .slice(0, 20);

      return candidates.map((cand) => ({
        id: cand.id,
        label: cand.title,
        sublabel: cand.identifier,
        icon:
          mode === 'duplicate' ? (
            <GitMerge className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          ) : (
            <StatusIcon
              status={cand.status}
              category={cand.statusCategory}
              color={cand.statusDef.color}
              startedProgress={workspaceStore.getStartedProgress(cand.status)}
              className="w-3.5 h-3.5 shrink-0"
            />
          ),
        isSelected:
          mode === 'relation' && singleIssue
            ? relationKind === 'blocking'
              ? singleIssue.blockingIds.includes(cand.id)
              : singleIssue.blockedByIds.includes(cand.id)
            : singleIssue?.duplicateOfId === cand.id,
        apply: () => {
          if (!sourceId) return;
          if (mode === 'duplicate') {
            workspaceStore.markAsDuplicate(sourceId, cand.id);
          } else {
            workspaceStore.addRelation(sourceId, cand.id, relationKind);
          }
          onClose();
        },
        preview: () => {
          const proj = cand.projectId
            ? workspaceStore.projectsById.get(cand.projectId)
            : null;
          return (
            <div className="space-y-3 text-[12px]">
              <div>
                <span className="font-mono text-[11px] text-muted">{cand.identifier}</span>
                <div className="text-[14px] font-semibold text-zinc-100 leading-snug mt-0.5">
                  {cand.title}
                </div>
              </div>
              <div className="border-t border-white/[0.06] pt-2.5 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Status</span>
                  <span className="inline-flex items-center gap-1.5 text-zinc-200">
                    <StatusIcon
                      status={cand.status}
                      category={cand.statusCategory}
                      color={cand.statusDef.color}
                      startedProgress={workspaceStore.getStartedProgress(cand.status)}
                      className="w-3.5 h-3.5"
                    />
                    <span>{cand.statusDef.name}</span>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Priority</span>
                  <span className="inline-flex items-center gap-1.5 text-zinc-200">
                    <PriorityIcon priority={cand.priority} className="w-3 h-3" />
                    <span>{PRIORITY_META[cand.priority].label}</span>
                  </span>
                </div>
                {proj && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Project</span>
                    <span className="text-zinc-200 truncate max-w-[180px]">{proj.name}</span>
                  </div>
                )}
                {cand.dueDate && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Due date</span>
                    <span className="font-mono tabular-nums text-zinc-200">
                      {formatShortDate(cand.dueDate)}
                    </span>
                  </div>
                )}
              </div>
              {cand.description && (
                <p className="text-[11px] text-zinc-400 leading-relaxed border-t border-white/[0.06] pt-2.5 line-clamp-4">
                  {cand.description}
                </p>
              )}
            </div>
          );
        },
      }));
    }

    if (mode === 'projectLabels' && targetProject) {
      const groupsById = workspaceStore.labelGroupsById;
      const projDomainId = targetProject.domainId ?? workspaceStore.defaultDomainId;
      const ordered = [...workspaceStore.labelsForDomain('project', projDomainId)].sort((a, b) => {
        const ga = a.groupId ? groupsById.get(a.groupId)?.name ?? '' : '';
        const gb = b.groupId ? groupsById.get(b.groupId)?.name ?? '' : '';
        if (ga === gb) return 0;
        if (!ga) return 1;
        if (!gb) return -1;
        return ga.localeCompare(gb);
      });
      return ordered.map((lbl, idx) => {
        const grp = lbl.groupId ? groupsById.get(lbl.groupId) : null;
        return {
          id: lbl.id,
          label: lbl.name,
          groupName: grp?.name,
          groupExclusive: grp?.exclusive,
          hotkey: idx < 9 ? String(idx + 1) : undefined,
          icon: (
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: lbl.color }}
            />
          ),
          isSelected: targetProject.labels.includes(lbl.id),
          apply: () => {
            workspaceStore.toggleLabelOnProject(targetProject.id, lbl.id);
          },
        };
      });
    }

    // Issue Labels (reactive custom issue-scoped labels from WorkspaceStore)
    const groupsById = workspaceStore.labelGroupsById;
    const issueDomainId =
      singleIssue?.domainId ??
      (targetIds.length > 0
        ? workspaceStore.issuesById.get(targetIds[0])?.domainId ??
          workspaceStore.effectiveDomainId
        : workspaceStore.effectiveDomainId);
    const orderedIssueLabels = [...workspaceStore.labelsForDomain('issue', issueDomainId)].sort((a, b) => {
      const ga = a.groupId ? groupsById.get(a.groupId)?.name ?? '' : '';
      const gb = b.groupId ? groupsById.get(b.groupId)?.name ?? '' : '';
      if (ga === gb) return 0;
      if (!ga) return 1;
      if (!gb) return -1;
      return ga.localeCompare(gb);
    });
    return orderedIssueLabels.map((lbl, idx) => {
      const grp = lbl.groupId ? groupsById.get(lbl.groupId) : null;
      const allHave =
        targetIds.length > 0 &&
        targetIds.every((id) =>
          workspaceStore.issuesById.get(id)?.labels.includes(lbl.id)
        );

      return {
        id: lbl.id,
        label: lbl.name,
        groupName: grp?.name,
        groupExclusive: grp?.exclusive,
        hotkey: idx < 9 ? String(idx + 1) : undefined,
        icon: (
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: lbl.color }}
          />
        ),
        isSelected: allHave,
        apply: () => {
          workspaceStore.toggleLabelOnIssues(targetIds, lbl.id);
        },
      };
    });
  }, [
    mode,
    targetIds,
    singleIssue,
    targetProject,
    query,
    relationKind,
    onClose,
    workspaceStore.labels,
    workspaceStore.labelGroups,
    workspaceStore.projects,
    workspaceStore.workflowStates,
    workspaceStore.projectStatuses,
    workspaceStore.domains,
  ]);

  const isLabelMode = mode === 'labels' || mode === 'projectLabels';
  const isDateMode = mode === 'dueDate' || mode === 'projectTargetDate';

  const labelTargetDomainId =
    mode === 'projectLabels'
      ? targetProject?.domainId ?? workspaceStore.defaultDomainId
      : singleIssue?.domainId ??
        (targetIds.length > 0
          ? workspaceStore.issuesById.get(targetIds[0])?.domainId ??
            workspaceStore.effectiveDomainId
          : workspaceStore.effectiveDomainId);

  const labelGroupSummaries = useMemo(() => {
    if (!isLabelMode) return [];
    const scopeLabels =
      mode === 'projectLabels'
        ? workspaceStore.labelsForDomain('project', labelTargetDomainId)
        : workspaceStore.labelsForDomain('issue', labelTargetDomainId);
    const scopeGroups =
      mode === 'projectLabels'
        ? workspaceStore.labelGroupsForDomain('project', labelTargetDomainId)
        : workspaceStore.labelGroupsForDomain('issue', labelTargetDomainId);

    return scopeGroups
      .map((grp) => {
        const members = scopeLabels.filter((l) => l.groupId === grp.id);
        if (members.length === 0) return null;
        const activeMembers =
          mode === 'projectLabels' && targetProject
            ? members.filter((l) => targetProject.labels.includes(l.id))
            : members.filter(
                (l) =>
                  targetIds.length > 0 &&
                  targetIds.every((id) =>
                    workspaceStore.issuesById.get(id)?.labels.includes(l.id)
                  )
              );
        return { group: grp, members, activeMembers };
      })
      .filter(Boolean) as {
      group: { id: string; name: string; exclusive: boolean };
      members: typeof workspaceStore.issueLabels;
      activeMembers: typeof workspaceStore.issueLabels;
    }[];
  }, [
    isLabelMode,
    mode,
    targetProject,
    targetIds,
    labelTargetDomainId,
    workspaceStore.labels,
    workspaceStore.labelGroups,
  ]);

  const ungroupedLabels = useMemo(() => {
    if (!isLabelMode) return [];
    const scopeLabels =
      mode === 'projectLabels'
        ? workspaceStore.labelsForDomain('project', labelTargetDomainId)
        : workspaceStore.labelsForDomain('issue', labelTargetDomainId);
    return scopeLabels.filter(
      (l) => !l.groupId || !workspaceStore.labelGroupsById.has(l.groupId)
    );
  }, [isLabelMode, mode, labelTargetDomainId, workspaceStore.labels, workspaceStore.labelGroups]);

  const useGroupedInlineLabels =
    isLabelMode &&
    query.trim() === '' &&
    labelGroupSummaries.length > 0;

  const filtered = useMemo(() => {
    if (mode === 'relation' || mode === 'duplicate' || mode === 'parent') return options;
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.id === 'parsed-date' ||
        o.label.toLowerCase().includes(q) ||
        (o.groupName?.toLowerCase().includes(q) ?? false) ||
        (o.sublabel?.toLowerCase().includes(q) ?? false)
    );
  }, [options, query, mode]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query, mode]);

  const heading = (() => {
    switch (mode) {
      case 'status':
        return `Change status for ${targetLabel}`;
      case 'priority':
        return `Set priority for ${targetLabel}`;
      case 'project':
        return `Move ${targetLabel} to project`;
      case 'domain':
        return `Move ${targetLabel} to domain`;
      case 'projectDomain':
        return `Move ${targetProject?.name ?? 'project'} to domain`;
      case 'milestone':
        return `Set milestone for ${targetLabel}`;
      case 'dueDate':
        return `Set due date for ${targetLabel}`;
      case 'estimate':
        return `Set estimate for ${targetLabel}`;
      case 'parent':
        return `Set parent issue for ${targetLabel}`;
      case 'relation':
        return `Link relation for ${targetLabel}`;
      case 'duplicate':
        return `Mark ${targetLabel} as duplicate of...`;
      case 'projectStatus':
        return `Set status for ${targetProject?.name ?? 'project'}`;
      case 'projectPriority':
        return `Set priority for ${targetProject?.name ?? 'project'}`;
      case 'projectTargetDate':
        return `Target date for ${targetProject?.name ?? 'project'}`;
      case 'projectLabels':
        return `Project labels for ${targetProject?.name ?? 'project'}`;
      case 'labels':
        return `Toggle labels for ${targetLabel}`;
    }
  })();

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (showCalendar) {
        setShowCalendar(false);
        return;
      }
      if (expandedGroupId) {
        setExpandedGroupId(null);
        return;
      }
      if (onBack) {
        onBack();
        return;
      }
      onClose();
      return;
    }

    if (e.key === 'ArrowLeft' && query === '' && !showCalendar) {
      if (expandedGroupId) {
        e.preventDefault();
        e.stopPropagation();
        setExpandedGroupId(null);
        return;
      }
      if (onBack) {
        e.preventDefault();
        e.stopPropagation();
        onBack();
        return;
      }
    }

    if (e.key === 'Backspace' && query === '' && expandedGroupId) {
      e.preventDefault();
      e.stopPropagation();
      setExpandedGroupId(null);
      return;
    }

    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key.toLowerCase() === 'n')) {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightIndex((prev) => (prev + 1) % filtered.length);
      }
      return;
    }

    if (e.key === 'ArrowUp' || (e.ctrlKey && e.key.toLowerCase() === 'p')) {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const picked = filtered[highlightIndex];
      if (picked) {
        picked.apply();
        if (isLabelMode && picked.id !== 'custom-date') onClose();
      }
      return;
    }

    if (
      query === '' &&
      mode !== 'relation' &&
      mode !== 'duplicate' &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey
    ) {
      const matchHotkey = options.find((o) => o.hotkey === e.key);
      if (matchHotkey) {
        e.preventDefault();
        matchHotkey.apply();
      }
    }
  };

  const isWideStatusDialog = !embedded && mode === 'status';
  const hasSplitPreview =
    !embedded &&
    !anchor &&
    (mode === 'project' ||
      mode === 'domain' ||
      mode === 'projectDomain' ||
      mode === 'milestone' ||
      mode === 'parent' ||
      mode === 'relation' ||
      mode === 'duplicate');
  const highlightedOpt = filtered[highlightIndex] ?? null;
  const contextChipLabel = singleIssue
    ? `${singleIssue.identifier} · ${singleIssue.title}`
    : targetProject
      ? targetProject.name
      : targetLabel;

  const isAnchored = !embedded && Boolean(anchor) && !isWideStatusDialog;
  const popoverWidth = hasSplitPreview
    ? 680
    : isWideStatusDialog
      ? 620
      : isAnchored
        ? 276
        : 400;
  const anchoredStyle: React.CSSProperties | undefined = (() => {
    if (!isAnchored || !anchor) return undefined;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const estHeight = showCalendar ? 340 : 280;
    const left = Math.max(
      12,
      Math.min(anchor.left, vw - popoverWidth - 12)
    );
    const fitsBelow = anchor.bottom + 6 + estHeight <= vh - 12;
    const top = fitsBelow
      ? anchor.bottom + 6
      : Math.max(12, anchor.top - estHeight - 6);
    return { top, left, width: popoverWidth };
  })();

  const activeDrillGroup = expandedGroupId
    ? labelGroupSummaries.find((s) => s.group.id === expandedGroupId) ?? null
    : null;

  const inputPlaceholder = activeDrillGroup
    ? `${activeDrillGroup.group.name}...`
    : mode === 'status' || mode === 'projectStatus'
      ? 'Change status...'
      : mode === 'priority' || mode === 'projectPriority'
        ? 'Set priority...'
        : mode === 'project'
          ? 'Move to project...'
          : mode === 'domain' || mode === 'projectDomain'
            ? 'Move to domain...'
            : mode === 'milestone'
            ? 'Set milestone...'
            : mode === 'estimate'
              ? 'Set estimate...'
              : mode === 'relation' || mode === 'duplicate' || mode === 'parent'
                ? 'Search issue ID or title...'
                : isDateMode
                  ? 'Try: 24h, 7 days, Feb 9'
                  : isLabelMode
                    ? 'Change or add labels...'
                    : 'Filter options...';

  const innerContent = (
    <>
      {!embedded && !isAnchored && (
        <div
          className={`px-3.5 ${
            isWideStatusDialog ? 'pt-3 pb-1.5' : 'pt-2.5 pb-1'
          } flex items-center justify-between gap-2 text-[11px] font-medium text-muted`}
        >
          {hasSplitPreview || isWideStatusDialog ? (
            <span className="inline-flex items-center max-w-full px-2 py-0.5 rounded-[5px] bg-white/[0.06] text-[11px] font-medium text-zinc-300 truncate">
              {contextChipLabel}
            </span>
          ) : (
            <span className="truncate">{heading}</span>
          )}
          {isLabelMode && (
            <span className="text-[10px] text-muted shrink-0">Esc to close</span>
          )}
        </div>
      )}

      {mode === 'relation' && (
        <div className="px-3 pb-2 pt-2 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRelationKind('blocking')}
            className={`h-6 px-2.5 rounded-[5px] text-[11px] font-medium cursor-pointer ${
              relationKind === 'blocking'
                ? 'bg-[#5E6AD2] text-white'
                : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Blocks
          </button>
          <button
            type="button"
            onClick={() => setRelationKind('blockedBy')}
            className={`h-6 px-2.5 rounded-[5px] text-[11px] font-medium cursor-pointer ${
              relationKind === 'blockedBy'
                ? 'bg-[#5E6AD2] text-white'
                : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Blocked by
          </button>
        </div>
      )}

      {!showCalendar && (
        <div
          className={`${
            isWideStatusDialog
              ? 'px-4 pb-3 pt-1'
              : embedded || isAnchored
                ? 'px-3 h-10'
                : 'px-3 pb-2.5'
          } border-b border-white/[0.07] flex items-center gap-2`}
        >
          {activeDrillGroup && (
            <button
              type="button"
              aria-label="Back to label groups"
              onClick={() => setExpandedGroupId(null)}
              className="p-0.5 rounded text-muted hover:text-zinc-100 hover:bg-white/[0.07] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
          {!activeDrillGroup && embedded && onBack && (
            <button
              type="button"
              aria-label="Back to menu"
              onClick={onBack}
              className="p-0.5 rounded text-muted hover:text-zinc-100 hover:bg-white/[0.07] cursor-pointer shrink-0 sm:hidden"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={inputPlaceholder}
            className={`flex-1 min-w-0 bg-transparent ${
              isWideStatusDialog ? 'text-[14px]' : 'text-[13px]'
            } text-zinc-100 placeholder:text-muted focus:outline-none`}
          />
          {isDateMode && !embedded && (
            <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
              <kbd className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-mono text-muted bg-white/[0.05] border border-white/[0.1] rounded-[4px]">
                ⇧
              </kbd>
              <kbd className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-mono text-muted bg-white/[0.05] border border-white/[0.1] rounded-[4px]">
                D
              </kbd>
            </span>
          )}
          {isLabelMode && !embedded && (
            <kbd
              className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-mono text-muted bg-white/[0.05] border border-white/[0.1] rounded-[4px] shrink-0"
              aria-hidden="true"
            >
              L
            </kbd>
          )}
        </div>
      )}

        {showCalendar && isDateMode ? (
          <div className="p-2.5 space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <button
                type="button"
                onClick={() => setShowCalendar(false)}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <span className="text-[11px] text-muted">Pick exact date</span>
            </div>
            <CalendarMonthGrid
              selectedDateStr={
                mode === 'projectTargetDate'
                  ? targetProject?.targetDate
                    ? toLocalDateStr(new Date(targetProject.targetDate))
                    : ''
                  : singleIssue?.dueDate
                    ? toLocalDateStr(new Date(singleIssue.dueDate))
                    : ''
              }
              onSelectDate={(ts) => {
                if (mode === 'projectTargetDate' && targetProject) {
                  workspaceStore.updateProject(targetProject.id, { targetDate: ts });
                  workspaceStore.showToast(
                    `Target date · ${formatShortDate(ts)}`,
                    false
                  );
                } else {
                  workspaceStore.patchIssues(
                    targetIds,
                    { dueDate: ts },
                    `Due ${formatShortDate(ts)}`
                  );
                }
                onClose();
              }}
              onClear={
                (mode === 'projectTargetDate' && targetProject?.targetDate) ||
                (mode === 'dueDate' && singleIssue?.dueDate)
                  ? () => {
                      if (mode === 'projectTargetDate' && targetProject) {
                        workspaceStore.updateProject(targetProject.id, {
                          targetDate: null,
                        });
                        workspaceStore.showToast(
                          'Cleared project target date',
                          false
                        );
                      } else {
                        workspaceStore.patchIssues(
                          targetIds,
                          { dueDate: null },
                          'Removed due date'
                        );
                      }
                      onClose();
                    }
                  : undefined
              }
            />
          </div>
        ) : useGroupedInlineLabels ? (
          <div className="py-1.5 max-h-[300px] overflow-y-auto">
            {activeDrillGroup ? (
              activeDrillGroup.members.map((lbl) => {
                const checked =
                  mode === 'projectLabels' && targetProject
                    ? targetProject.labels.includes(lbl.id)
                    : targetIds.length > 0 &&
                      targetIds.every((id) =>
                        workspaceStore.issuesById.get(id)?.labels.includes(lbl.id)
                      );
                return (
                  <button
                    key={lbl.id}
                    type="button"
                    onClick={() => {
                      if (mode === 'projectLabels' && targetProject) {
                        workspaceStore.toggleLabelOnProject(targetProject.id, lbl.id);
                      } else {
                        workspaceStore.toggleLabelOnIssues(targetIds, lbl.id);
                      }
                    }}
                    className="w-full px-3 h-8 flex items-center gap-2.5 text-[13px] text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-[3px] flex items-center justify-center shrink-0 border ${
                        checked
                          ? 'bg-[#5E6AD2] border-[#5E6AD2] text-white'
                          : 'border-white/20 bg-transparent'
                      }`}
                    >
                      {checked && <Check className="w-2.5 h-2.5 stroke-[2.75]" />}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: lbl.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{lbl.name}</span>
                  </button>
                );
              })
            ) : (
              <>
                {labelGroupSummaries.map(({ group, activeMembers }) => {
                  const hasActive = activeMembers.length > 0;
                  const activeColor = activeMembers[0]?.color ?? '#8B8E98';
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => setExpandedGroupId(group.id)}
                      className="w-full px-3 h-8 flex items-center justify-between gap-2 text-[13px] text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-3.5 h-3.5 rounded-[3px] flex items-center justify-center shrink-0 border ${
                            hasActive
                              ? 'bg-[#5E6AD2] border-[#5E6AD2] text-white'
                              : 'border-white/20 bg-transparent'
                          }`}
                        >
                          {hasActive && <Check className="w-2.5 h-2.5 stroke-[2.75]" />}
                        </span>
                        <GroupDotsIcon color={activeColor} />
                        <span className="font-medium text-zinc-100 shrink-0">
                          {group.name}
                        </span>
                        {hasActive && (
                          <span className="text-muted truncate text-[12px]">
                            {activeMembers.map((m) => m.name).join(', ')}
                          </span>
                        )}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-muted shrink-0" />
                    </button>
                  );
                })}
                {ungroupedLabels.length > 0 && (
                  <>
                    <div className="mt-1.5 pt-1.5 px-3 pb-1 border-t border-white/[0.07] text-[11px] font-medium text-muted">
                      Labels
                    </div>
                    {ungroupedLabels.map((lbl) => {
                      const checked =
                        mode === 'projectLabels' && targetProject
                          ? targetProject.labels.includes(lbl.id)
                          : targetIds.length > 0 &&
                            targetIds.every((id) =>
                              workspaceStore.issuesById.get(id)?.labels.includes(lbl.id)
                            );
                      return (
                        <button
                          key={lbl.id}
                          type="button"
                          onClick={() => {
                            if (mode === 'projectLabels' && targetProject) {
                              workspaceStore.toggleLabelOnProject(targetProject.id, lbl.id);
                            } else {
                              workspaceStore.toggleLabelOnIssues(targetIds, lbl.id);
                            }
                          }}
                          className="w-full px-3 h-8 flex items-center gap-2.5 text-[13px] text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-[3px] flex items-center justify-center shrink-0 border ${
                              checked
                                ? 'bg-[#5E6AD2] border-[#5E6AD2] text-white'
                                : 'border-white/20 bg-transparent'
                            }`}
                          >
                            {checked && <Check className="w-2.5 h-2.5 stroke-[2.75]" />}
                          </span>
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: lbl.color }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{lbl.name}</span>
                        </button>
                      );
                    })}
                  </>
                )}
              </>
            )}
          </div>
        ) : (
          <div className={hasSplitPreview ? 'flex min-h-[240px] max-h-[340px]' : ''}>
            <div
              className={`${
                hasSplitPreview
                  ? 'w-full sm:w-[290px] shrink-0 sm:border-r border-white/[0.07] py-1.5'
                  : isWideStatusDialog
                    ? 'py-1.5 max-h-[56vh]'
                    : embedded
                      ? 'py-1.5 max-h-[60vh]'
                      : 'py-1.5 max-h-[280px]'
              } overflow-y-auto`}
            >
              {filtered.length === 0 ? (
                <div className="px-3.5 py-4 text-[12px] text-muted text-center space-y-2">
                  <div>
                    {mode === 'milestone'
                      ? 'Assign a project with milestones first (⇧P).'
                      : 'No matching options'}
                  </div>
                </div>
              ) : (
                filtered.map((opt, idx) => {
                  const isHighlighted = idx === highlightIndex;
                  const prevGroup = idx > 0 ? filtered[idx - 1].groupName : undefined;
                  const showGroupHeader =
                    isLabelMode && opt.groupName && opt.groupName !== prevGroup;
                  const showUngroupedHeader =
                    isLabelMode &&
                    !opt.groupName &&
                    idx > 0 &&
                    Boolean(prevGroup);
                  const usePlainHotkey =
                    embedded || mode === 'status' || mode === 'projectStatus';
                  const useWhiteCheck =
                    embedded || mode === 'status' || mode === 'projectStatus';

                  return (
                    <div key={opt.id}>
                      {showGroupHeader && (
                        <div className="px-3 pt-2 pb-1 flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-muted">
                          <span>{opt.groupName}</span>
                          {opt.groupExclusive && (
                            <span className="normal-case tracking-normal text-muted">
                              Single-select
                            </span>
                          )}
                        </div>
                      )}
                      {showUngroupedHeader && (
                        <div className="px-3 pt-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted border-t border-white/[0.05] mt-1">
                          Other labels
                        </div>
                      )}
                      <button
                        type="button"
                        onMouseEnter={() => setHighlightIndex(idx)}
                        onClick={() => opt.apply()}
                        className={`w-full ${
                          isWideStatusDialog ? 'px-4 h-10' : 'px-3 h-8'
                        } flex items-center justify-between gap-2 text-[13px] cursor-pointer transition-colors ${
                          isHighlighted
                            ? 'bg-white/[0.08] text-zinc-100'
                            : 'text-zinc-200 hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {opt.icon}
                          {opt.sublabel &&
                          (mode === 'relation' || mode === 'duplicate' || mode === 'parent') ? (
                            <span className="font-mono text-[11px] text-muted shrink-0 tabular-nums">
                              {opt.sublabel}
                            </span>
                          ) : null}
                          <span className="truncate font-medium">{opt.label}</span>
                        </span>

                        <span className="flex items-center gap-2.5 shrink-0">
                          {opt.sublabel &&
                          mode !== 'status' &&
                          mode !== 'relation' &&
                          mode !== 'duplicate' &&
                          mode !== 'parent' ? (
                            <span
                              className={`text-[11px] truncate max-w-[140px] ${
                                mode === 'projectStatus' || isDateMode
                                  ? 'text-muted'
                                  : 'font-mono text-muted tabular-nums'
                              }`}
                            >
                              {opt.sublabel}
                            </span>
                          ) : null}
                          {opt.isSelected && (
                            <Check
                              className={`w-3.5 h-3.5 ${
                                useWhiteCheck ? 'text-zinc-100' : 'text-[#7C86E8]'
                              }`}
                            />
                          )}
                          {opt.hotkey ? (
                            usePlainHotkey ? (
                              <span className="w-4 text-right text-[12px] font-mono tabular-nums text-muted">
                                {opt.hotkey}
                              </span>
                            ) : (
                              <kbd className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-mono text-muted bg-white/[0.04] border border-white/[0.08] rounded-[4px]">
                                {opt.hotkey}
                              </kbd>
                            )
                          ) : null}
                        </span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {hasSplitPreview && (
              <div className="hidden sm:flex flex-1 min-w-0 flex-col p-4 bg-[#16161A] overflow-y-auto">
                {highlightedOpt?.preview ? (
                  highlightedOpt.preview()
                ) : (
                  <div className="flex-1 flex items-center justify-center text-[12px] text-muted">
                    {highlightedOpt?.id === 'none'
                      ? 'Clears this assignment'
                      : 'Select an option to preview'}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

      {!embedded && (mode === 'labels' || mode === 'projectLabels') && (
        <div className="px-3.5 py-2 border-t border-white/[0.07] bg-[#16161A] flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              onClose();
              workspaceStore.setLabelManagerOpen(
                true,
                mode === 'projectLabels' ? 'project' : 'issue'
              );
            }}
            className="text-[11px] text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Settings2 className="w-3 h-3" />
            <span>
              {mode === 'projectLabels'
                ? 'Create or edit project labels...'
                : 'Create or edit issue labels...'}
            </span>
          </button>
        </div>
      )}

      {hasSplitPreview && (
        <div className="px-3.5 h-9 border-t border-white/[0.07] bg-[#16161A] flex items-center justify-between text-[11px] text-muted">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-zinc-300 font-medium">
              <kbd className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-mono text-zinc-300 bg-white/[0.06] border border-white/[0.09] rounded-[4px]">
                ↵
              </kbd>
              <span>
                {mode === 'project'
                  ? 'Move'
                  : mode === 'relation'
                    ? 'Link'
                    : mode === 'duplicate'
                      ? 'Mark duplicate'
                      : 'Apply'}
              </span>
            </span>
            {mode === 'relation' && singleIssue && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-muted truncate">
                <Link2 className="w-3 h-3 shrink-0" />
                <span>Bidirectional sync</span>
              </span>
            )}
            {mode === 'parent' && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-muted truncate">
                <CornerDownRight className="w-3 h-3 shrink-0" />
                <span>Cycle-safe hierarchy</span>
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-1.5 text-muted shrink-0">
            <kbd className="inline-flex items-center justify-center h-[18px] px-1 text-[10px] font-mono text-muted bg-white/[0.04] border border-white/[0.08] rounded-[4px]">
              Esc
            </kbd>
            <span>Close</span>
          </span>
        </div>
      )}
    </>
  );

  if (embedded) {
    return (
      <div
        role="menu"
        aria-label={heading}
        className="w-full overflow-hidden rounded-[8px] bg-[#151821]"
      >
        {innerContent}
      </div>
    );
  }

  return (
    <div
      className={
        isAnchored
          ? 'fixed inset-0 z-50 bg-transparent'
          : isWideStatusDialog
            ? 'fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/15'
            : 'fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/55'
      }
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={heading}
        style={anchoredStyle}
        className={`${
          isAnchored
            ? 'fixed rounded-[10px]'
            : `w-full ${
                hasSplitPreview
                  ? 'max-w-[680px]'
                  : isWideStatusDialog
                    ? 'max-w-[620px]'
                    : 'max-w-[400px]'
              } mx-4 rounded-[10px]`
        } bg-[#1C1C21] border border-white/[0.12] cadence-overlay cadence-overlay-in overflow-hidden`}
      >
        {innerContent}
      </div>
    </div>
  );
});
