import { useCallback, useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Archive,
  Bookmark,
  BookmarkPlus,
  Calendar,
  ChevronDown,
  ChevronRight,
  List,
  ListFilter,
  PanelRight,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  PRIORITY_META,
  PROJECT_HEALTH_META,
} from '../data/seed';
import { formatShortDate, workspaceStore } from '../store/workspaceStore';
import {
  IssuePriority,
  Project,
  ProjectFilterRule,
  ProjectHealth,
  ProjectVisibleProperty,
} from '../types/issue';
import {
  KbdTokens,
  MilestoneDiamondIcon,
  PriorityIcon,
  ProjectHealthIcon,
  ProjectStatusIcon,
} from './Icons';
import { ProjectsViewDetailsDrawer } from './ProjectsViewDetailsDrawer';
import { ProjectBadge } from './ui/ProjectIconPicker';
import { SegmentedProgressBar } from './ui/SharedPrimitives';

function formatCompactAge(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 14) return `${diffDay}d`;
  const diffWk = Math.floor(diffDay / 7);
  if (diffWk < 8) return `${diffWk}w`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return `${diffMo}mo`;
  return `${Math.floor(diffDay / 365)}y`;
}

const POINTER_DEADZONE_PX = 4;

const PROJECT_FIELD_LABELS: Record<ProjectFilterRule['field'], string> = {
  domain: 'Domain',
  status: 'Status',
  priority: 'Priority',
  health: 'Health',
  label: 'Label',
  targetDate: 'Target date',
  milestones: 'Milestones',
  archived: 'Archived',
};

const TARGET_DATE_LABELS: Record<string, string> = {
  overdue: 'Overdue',
  has_date: 'Has target date',
  no_date: 'No target date',
};

const MILESTONE_LABELS: Record<string, string> = {
  has_milestones: 'Has milestones',
  no_milestones: 'No milestones',
  has_open: 'Has open milestones',
};

function formatProjectRuleValue(rule: ProjectFilterRule): string {
  switch (rule.field) {
    case 'status':
      return workspaceStore.getProjectStatusDef(rule.value).name;
    case 'priority':
      return PRIORITY_META[rule.value as IssuePriority]?.label ?? rule.value;
    case 'domain':
      return workspaceStore.domainsById.get(rule.value)?.name ?? rule.value;
    case 'health':
      if (rule.value === 'none') return 'No update';
      return PROJECT_HEALTH_META[rule.value as ProjectHealth]?.label ?? rule.value;
    case 'label':
      if (rule.value === 'none') return 'No label';
      return workspaceStore.labelsById.get(rule.value)?.name ?? rule.value;
    case 'targetDate':
      return TARGET_DATE_LABELS[rule.value] ?? rule.value;
    case 'milestones':
      return MILESTONE_LABELS[rule.value] ?? rule.value;
    case 'archived':
      return rule.value === 'true' ? 'Archived' : 'Active';
  }
}

interface ProjectsOverviewProps {
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export const ProjectsOverview = observer(function ProjectsOverview({
  searchInputRef,
}: ProjectsOverviewProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastRenameSignalRef = useRef(workspaceStore.projectRenameSignal);

  const inputMode = workspaceStore.inputMode;
  const display = workspaceStore.currentProjectDisplay;
  const projects = workspaceStore.filteredProjects;
  const groups = workspaceStore.groupedProjects;
  const activeFilters = workspaceStore.activeProjectFilters;
  const activeSavedView = workspaceStore.activeSavedProjectView;
  const visibleProps = new Set<ProjectVisibleProperty>(display.visibleProperties);
  const isGrouped = display.groupBy !== 'none';
  const hasFilterStrip =
    activeFilters.length > 0 ||
    workspaceStore.projectsSearchQuery.trim() !== '' ||
    activeSavedView !== null;

  useEffect(() => {
    if (inputMode === 'keyboard') {
      lastPointerPosRef.current = null;
    }
  }, [inputMode]);

  useEffect(() => {
    if (workspaceStore.projectRenameSignal !== lastRenameSignalRef.current) {
      lastRenameSignalRef.current = workspaceStore.projectRenameSignal;
      const targetId = workspaceStore.activeProjectCursorId;
      const target = targetId ? workspaceStore.projectsById.get(targetId) : null;
      if (target) {
        setRenamingId(target.id);
        setRenameDraft(target.name);
      }
    }
  }, [workspaceStore.projectRenameSignal]);

  const toggleGroupCollapsed = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleRowPointerMove = useCallback(
    (e: React.PointerEvent, projectId: string) => {
      if (workspaceStore.hasOverlayOpen || renamingId !== null) return;
      const last = lastPointerPosRef.current;
      if (workspaceStore.inputMode === 'keyboard') {
        if (!last) {
          lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
          return;
        }
        const dist = Math.abs(e.clientX - last.x) + Math.abs(e.clientY - last.y);
        if (dist < POINTER_DEADZONE_PX) return;
        workspaceStore.setInputMode('pointer');
      }
      lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
      if (e.movementX !== 0 || e.movementY !== 0) {
        if (workspaceStore.activeProjectCursorId !== projectId) {
          workspaceStore.focusProjectRow(projectId);
        }
      }
    },
    [renamingId]
  );

  const commitRename = (projectId: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      workspaceStore.updateProject(projectId, { name: trimmed });
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const renderProjectRow = (project: Project) => {
    const isFocused = workspaceStore.activeProjectCursorId === project.id;
    const stats = workspaceStore.getProjectStats(project.id);
    const statusDef = workspaceStore.getProjectStatusDef(project.status);
    const isRenaming = renamingId === project.id;
    const nextMilestone =
      project.milestones.find((m) => !m.completed) ?? null;
    const latestUpdateTs =
      project.updates && project.updates.length > 0
        ? Math.max(...project.updates.map((u) => u.createdAt))
        : null;
    const isFav = workspaceStore.isFavorited('project', project.id);

    return (
      <div
        key={project.id}
        onPointerMove={(e) => handleRowPointerMove(e, project.id)}
        onPointerDown={() => workspaceStore.focusProjectRow(project.id)}
        onContextMenu={(e) => {
          if (isRenaming) return;
          e.preventDefault();
          e.stopPropagation();
          workspaceStore.focusProjectRow(project.id);
          workspaceStore.openContextMenu({
            kind: 'project',
            x: e.clientX,
            y: e.clientY,
            projectId: project.id,
          });
        }}
        onClick={() => {
          if (isRenaming) return;
          workspaceStore.setView('project', project.id);
        }}
        className={`cadence-row relative group px-5 min-h-[44px] py-2.5 flex items-center gap-4 cursor-pointer select-none transition-colors ${
          isFocused ? 'bg-white/[0.05]' : ''
        }`}
      >
        {isFocused && (
          <span
            className="pointer-events-none absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r-[2px] bg-[#5E6AD2]"
            aria-hidden="true"
          />
        )}

        {/* Name, Bare Icon & Optional Inline Next Milestone */}
        <div className="flex-1 min-w-0 flex items-center gap-3">
          <ProjectBadge
            color={project.color}
            icon={project.icon}
            fallbackKey={project.id}
            variant="bare"
            size="sm"
          />
          <div className="min-w-0 flex-1">
            {isRenaming ? (
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitRename(project.id);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setRenamingId(null);
                  }
                }}
                onBlur={() => commitRename(project.id)}
                className="w-full max-w-[320px] h-6 px-2 -mx-2 rounded-[4px] bg-[#0E0E10] border border-[#5E6AD2]/80 text-[13px] font-medium text-zinc-100 focus:outline-none"
              />
            ) : (
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-[13px] font-medium text-zinc-100 truncate">
                  {project.name}
                </span>
                {isFav && (
                  <Star
                    className="w-3 h-3 text-amber-400 fill-current shrink-0"
                    aria-label="Favorited"
                  />
                )}
                {visibleProps.has('milestones') && nextMilestone && (
                  <span
                    className="hidden lg:inline-flex items-center gap-1 text-[11px] font-mono text-muted shrink-0 max-w-[160px]"
                    title={`Next milestone: ${nextMilestone.title}`}
                  >
                    <MilestoneDiamondIcon state="active" className="w-3 h-3 shrink-0" />
                    <span className="truncate">{nextMilestone.title}</span>
                  </span>
                )}
                {project.archived && (
                  <span className="text-[10px] font-mono text-muted shrink-0">
                    Archived
                  </span>
                )}
                {visibleProps.has('labels') && project.labels.length > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      workspaceStore.focusProjectRow(project.id);
                      workspaceStore.openPicker(
                        'projectLabels',
                        project.id,
                        e.currentTarget.getBoundingClientRect()
                      );
                    }}
                    title="Edit project labels (L)"
                    className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-zinc-200 shrink-0 cursor-pointer"
                  >
                    {project.labels.slice(0, 2).map((lblId) => {
                      const lbl = workspaceStore.labelsById.get(lblId);
                      if (!lbl) return null;
                      return (
                        <span key={lbl.id} className="inline-flex items-center gap-1">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: lbl.color }}
                          />
                          <span>{lbl.name}</span>
                        </span>
                      );
                    })}
                  </button>
                )}
              </div>
            )}
            {visibleProps.has('summary') && project.description && (
              <div className="text-[11px] text-muted truncate mt-0.5">
                {project.description}
              </div>
            )}
          </div>
        </div>

        {/* Health (with relative age of latest update) */}
        {visibleProps.has('health') && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              workspaceStore.setView('project', project.id, {
                projectTab: 'overview',
              });
            }}
            title="Open project overview & status updates"
            className="hidden sm:inline-flex w-[144px] shrink-0 h-7 px-2 -ml-2 rounded-[5px] hover:bg-white/[0.07] items-center gap-2 text-[12px] cursor-pointer"
          >
            <ProjectHealthIcon
              health={project.health ?? null}
              className="w-3.5 h-3.5 shrink-0"
            />
            <span
              className={`truncate inline-flex items-center gap-1 ${
                project.health
                  ? PROJECT_HEALTH_META[project.health].textClass
                  : 'text-muted'
              }`}
            >
              {project.health ? (
                <>
                  <span>{PROJECT_HEALTH_META[project.health].label}</span>
                  {latestUpdateTs && (
                    <span className="text-muted font-mono tabular-nums text-[11px]">
                      · {formatCompactAge(latestUpdateTs)}
                    </span>
                  )}
                </>
              ) : (
                'No updates'
              )}
            </span>
          </button>
        )}

        {/* Priority (icon-only, matching Linear) */}
        {visibleProps.has('priority') && (
          <button
            type="button"
            title={`Priority: ${PRIORITY_META[project.priority].label} (P)`}
            aria-label={`Priority: ${PRIORITY_META[project.priority].label}`}
            onClick={(e) => {
              e.stopPropagation();
              workspaceStore.focusProjectRow(project.id);
              workspaceStore.openPicker(
                'projectPriority',
                project.id,
                e.currentTarget.getBoundingClientRect()
              );
            }}
            className="w-[56px] shrink-0 h-7 rounded-[5px] hover:bg-white/[0.07] inline-flex items-center justify-center text-zinc-300 cursor-pointer"
          >
            <PriorityIcon priority={project.priority} className="w-3.5 h-3.5 shrink-0" />
          </button>
        )}

        {/* Target Date (blank when unset) */}
        {visibleProps.has('targetDate') && (
          <button
            type="button"
            title={
              project.targetDate
                ? `Change target date · ${formatShortDate(project.targetDate)} (⇧D)`
                : 'Set target date (⇧D)'
            }
            aria-label={
              project.targetDate
                ? `Target date ${formatShortDate(project.targetDate)}`
                : 'Set target date'
            }
            onClick={(e) => {
              e.stopPropagation();
              workspaceStore.focusProjectRow(project.id);
              workspaceStore.openPicker(
                'projectTargetDate',
                project.id,
                e.currentTarget.getBoundingClientRect()
              );
            }}
            className="hidden md:inline-flex w-[108px] shrink-0 h-7 px-2 -ml-2 rounded-[5px] hover:bg-white/[0.07] items-center gap-1.5 text-[12px] font-mono tabular-nums text-zinc-300 cursor-pointer"
          >
            {project.targetDate ? (
              <>
                <Calendar className="w-3.5 h-3.5 text-muted shrink-0" />
                <span className="truncate">{formatShortDate(project.targetDate)}</span>
              </>
            ) : null}
          </button>
        )}

        {/* Issues Count */}
        {visibleProps.has('issues') && (
          <div className="w-[56px] shrink-0 text-right text-[12px] font-mono tabular-nums text-zinc-300">
            {stats.total}
          </div>
        )}

        {/* Status Ring + Name + Completion Percentage */}
        {visibleProps.has('status') && (
          <button
            type="button"
            title={`Status: ${statusDef.name} · ${stats.progressPct}% (S)`}
            onClick={(e) => {
              e.stopPropagation();
              workspaceStore.focusProjectRow(project.id);
              workspaceStore.openPicker(
                'projectStatus',
                project.id,
                e.currentTarget.getBoundingClientRect()
              );
            }}
            className="w-[144px] shrink-0 h-7 px-2 -mr-2 rounded-[5px] hover:bg-white/[0.07] inline-flex items-center justify-end gap-1.5 text-[12px] text-zinc-300 cursor-pointer"
          >
            <ProjectStatusIcon
              status={project.status}
              category={statusDef.category}
              color={statusDef.color}
              progress={stats.total > 0 ? stats.progressPct / 100 : 0}
              className="w-3.5 h-3.5 shrink-0"
            />
            <span className="truncate">{statusDef.name}</span>
            <span className="font-mono tabular-nums text-[11px] text-muted shrink-0">
              {stats.progressPct}%
            </span>
          </button>
        )}
      </div>
    );
  };

  const renderBoardCard = (project: Project) => {
    const isFocused = workspaceStore.activeProjectCursorId === project.id;
    const stats = workspaceStore.getProjectStats(project.id);
    const statusDef = workspaceStore.getProjectStatusDef(project.status);
    const completedMilestones = project.milestones.filter((m) => m.completed).length;

    return (
      <div
        key={project.id}
        onPointerMove={(e) => handleRowPointerMove(e, project.id)}
        onPointerDown={() => workspaceStore.focusProjectRow(project.id)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          workspaceStore.focusProjectRow(project.id);
          workspaceStore.openContextMenu({
            kind: 'project',
            x: e.clientX,
            y: e.clientY,
            projectId: project.id,
          });
        }}
        onClick={() => workspaceStore.setView('project', project.id)}
        className={`relative p-3 rounded-[8px] border cursor-pointer select-none transition-colors space-y-2.5 ${
          isFocused
            ? 'bg-[#171A24] border-[#5E6AD2]/55'
            : 'bg-[#12141C] border-white/[0.06] hover:border-white/[0.12] hover:bg-[#151822]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-[3px] shrink-0"
              style={{ backgroundColor: project.color }}
              aria-hidden="true"
            />
            <span className="text-[13px] font-medium text-zinc-100 truncate">
              {project.name}
            </span>
          </div>
          {visibleProps.has('priority') && (
            <PriorityIcon
              priority={project.priority}
              className="w-3.5 h-3.5 shrink-0 mt-0.5"
            />
          )}
        </div>

        {visibleProps.has('summary') && project.description && (
          <p className="text-[11px] text-muted line-clamp-2 leading-relaxed">
            {project.description}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
          {visibleProps.has('status') && (
            <span className="inline-flex items-center gap-1.5 text-zinc-300">
              <ProjectStatusIcon
                status={project.status}
                category={statusDef.category}
                color={statusDef.color}
                className="w-3 h-3"
              />
              <span>{statusDef.name}</span>
            </span>
          )}
          {visibleProps.has('health') && (
            <span
              className={`inline-flex items-center gap-1.5 ${
                project.health
                  ? PROJECT_HEALTH_META[project.health].textClass
                  : 'text-muted'
              }`}
            >
              <ProjectHealthIcon health={project.health ?? null} className="w-3 h-3" />
              <span>
                {project.health
                  ? PROJECT_HEALTH_META[project.health].label
                  : 'No update'}
              </span>
            </span>
          )}
          {visibleProps.has('targetDate') && project.targetDate && (
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-muted">
              <Calendar className="w-3 h-3" />
              {formatShortDate(project.targetDate)}
            </span>
          )}
          {visibleProps.has('milestones') && project.milestones.length > 0 && (
            <span className="font-mono tabular-nums text-muted">
              {completedMilestones}/{project.milestones.length} ms
            </span>
          )}
        </div>

        {visibleProps.has('issues') && (
          <div className="flex items-center gap-2 pt-0.5">
            <div className="flex-1 h-1 rounded-full bg-white/[0.07] overflow-hidden flex">
              {stats.total > 0 && (
                <>
                  <div
                    className="h-full bg-[#5E6AD2]"
                    style={{ width: `${(stats.done / stats.total) * 100}%` }}
                  />
                  <div
                    className="h-full bg-amber-400/85"
                    style={{ width: `${(stats.inProgress / stats.total) * 100}%` }}
                  />
                </>
              )}
            </div>
            <span className="text-[10px] font-mono tabular-nums text-muted shrink-0">
              {stats.progressPct}%
            </span>
          </div>
        )}

        {visibleProps.has('labels') && project.labels.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {project.labels.slice(0, 3).map((lblId) => {
              const lbl = workspaceStore.labelsById.get(lblId);
              if (!lbl) return null;
              return (
                <span
                  key={lbl.id}
                  className="inline-flex items-center gap-1 text-[10px] text-zinc-400"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-[2px]"
                    style={{ backgroundColor: lbl.color }}
                  />
                  <span className="truncate max-w-[100px]">{lbl.name}</span>
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      data-input-mode={inputMode}
      onPointerDown={() => workspaceStore.setInputMode('pointer')}
      className="flex-1 flex flex-col min-h-0"
    >
      {/* Row 2: Shared Toolbar Strip matching Issue Views */}
      <div className="h-10 px-5 border-b border-white/[0.06] flex items-center justify-between gap-3 shrink-0">
        {/* Left: All projects + saved project view tabs */}
        <div
          role="tablist"
          aria-label="Project views"
          className="flex items-center gap-1 min-w-0 overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSavedView === null}
            onClick={() => workspaceStore.applySavedProjectView(null)}
            className={`h-7 px-2.5 rounded-[6px] border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeSavedView === null
                ? 'bg-white/[0.09] border-white/[0.12] text-zinc-100'
                : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
            }`}
          >
            All projects
          </button>

          {workspaceStore.savedProjectViews.length > 0 && (
            <div className="h-3.5 w-px bg-white/[0.08] mx-0.5 shrink-0" />
          )}

          {workspaceStore.savedProjectViews.map((sv) => {
            const isActive = activeSavedView?.id === sv.id;
            return (
              <div
                key={sv.id}
                className={`inline-flex items-center h-7 rounded-[6px] border text-[11px] font-medium transition-colors shrink-0 ${
                  isActive
                    ? 'bg-[#5E6AD2]/[0.16] border-[#5E6AD2]/45 text-zinc-100'
                    : 'bg-white/[0.02] border-white/[0.06] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05]'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => workspaceStore.applySavedProjectView(sv.id)}
                  className="h-full pl-2.5 pr-1.5 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Bookmark
                    className="w-3 h-3 shrink-0"
                    style={{ color: sv.color }}
                  />
                  <span className="truncate max-w-[140px]">{sv.name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete view ${sv.name}`}
                  title={`Delete view ${sv.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    workspaceStore.deleteProjectView(sv.id);
                  }}
                  className="h-full px-1.5 text-muted hover:text-red-300 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Right: Compact Search + Icon-only Filter, Display (incl. List/Board), Details */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Search (/) */}
          <div className="relative flex items-center w-[156px] h-7 rounded-[6px] bg-white/[0.025] border border-white/[0.06] focus-within:border-[#5E6AD2]/70 px-2">
            <Search className="w-3.5 h-3.5 text-muted shrink-0 mr-1.5" />
            <input
              ref={searchInputRef}
              type="text"
              value={workspaceStore.projectsSearchQuery}
              onChange={(e) => workspaceStore.setProjectsSearchQuery(e.target.value)}
              placeholder="Search..."
              aria-label="Search projects"
              className="w-full bg-transparent text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
            />
            {workspaceStore.projectsSearchQuery ? (
              <button
                type="button"
                onClick={() => workspaceStore.setProjectsSearchQuery('')}
                aria-label="Clear project search"
                className="text-muted hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            ) : (
              <KbdTokens tokens={['/']} />
            )}
          </div>

          {/* Filter (F) */}
          <button
            type="button"
            aria-label="Filter"
            onClick={() => workspaceStore.setFilterOpen(true)}
            title="Filter (F)"
            className={`h-7 min-w-7 px-2 rounded-[6px] border inline-flex items-center justify-center gap-1 text-[12px] transition-colors cursor-pointer whitespace-nowrap ${
              activeFilters.length > 0
                ? 'bg-[#5E6AD2]/[0.16] border-[#5E6AD2]/45 text-[#C7CDFC]'
                : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]'
            }`}
          >
            <ListFilter className="w-3.5 h-3.5" />
            {activeFilters.length > 0 && (
              <span className="font-mono text-[11px] tabular-nums">
                {activeFilters.length}
              </span>
            )}
          </button>

          {/* Display (⇧V — includes List/Board toggle) */}
          <button
            type="button"
            aria-label="Display"
            onClick={() => workspaceStore.setDisplayOptionsOpen(true)}
            title="Display options & layout (⇧V · ⌘B)"
            className="w-7 h-7 rounded-[6px] border border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          {/* Details (⌘I) */}
          <button
            type="button"
            aria-label="Details"
            aria-pressed={workspaceStore.projectsDetailsOpen}
            onClick={() => workspaceStore.toggleProjectsDetailsDrawer()}
            title="Toggle details sidebar (⌘I)"
            className={`w-7 h-7 rounded-[6px] border inline-flex items-center justify-center transition-colors cursor-pointer ${
              workspaceStore.projectsDetailsOpen
                ? 'bg-[#5E6AD2]/[0.16] border-[#5E6AD2]/45 text-[#C7CDFC]'
                : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]'
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tokenized Active Filter Strip */}
      {hasFilterStrip && (
        <div className="min-h-9 px-5 py-1.5 border-b border-white/[0.05] bg-[#131316] flex flex-wrap items-center justify-between gap-2 shrink-0 text-[12px]">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {activeFilters.map((rule) => (
              <div
                key={rule.id}
                className="inline-flex items-center h-6 rounded-[5px] bg-[#151822] border border-white/[0.1] overflow-hidden text-[11px]"
              >
                <span className="px-2 text-zinc-400">
                  {PROJECT_FIELD_LABELS[rule.field]}
                </span>
                <button
                  type="button"
                  title="Click to toggle is / is not"
                  onClick={() => workspaceStore.toggleProjectFilterOperator(rule.id)}
                  className="h-full px-1.5 bg-white/[0.03] hover:bg-white/[0.08] border-x border-white/[0.07] text-[#8A94F0] font-medium cursor-pointer"
                >
                  {rule.operator === 'is' ? 'is' : 'is not'}
                </button>
                <span className="px-2 text-zinc-100 font-medium">
                  {formatProjectRuleValue(rule)}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${PROJECT_FIELD_LABELS[rule.field]} filter`}
                  onClick={() => workspaceStore.removeProjectFilter(rule.id)}
                  className="h-full px-1.5 text-muted hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => workspaceStore.setFilterOpen(true)}
              className="h-6 px-2 rounded-[5px] border border-dashed border-white/[0.12] hover:border-white/[0.25] text-[11px] text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Filter</span>
            </button>

            {(activeFilters.length > 0 || workspaceStore.projectsSearchQuery) && (
              <button
                type="button"
                onClick={() => workspaceStore.clearProjectFilters()}
                className="h-6 px-2 rounded-[5px] text-[11px] text-muted hover:text-zinc-200 hover:bg-white/[0.05] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeSavedView === null ? (
              <button
                type="button"
                onClick={() => workspaceStore.setSaveViewOpen(true)}
                className="h-6 px-2.5 rounded-[5px] bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookmarkPlus className="w-3 h-3 text-[#8A94F0]" />
                <span>Save view</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => workspaceStore.deleteProjectView(activeSavedView.id)}
                className="h-6 px-2.5 rounded-[5px] hover:bg-red-500/15 text-[11px] text-zinc-400 hover:text-red-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete view</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content + Optional Details Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {projects.length === 0 && !display.showEmptyGroups ? (
            <div className="flex-1 overflow-y-auto flex items-center justify-center p-8">
              <div className="py-12 text-center space-y-3.5 max-w-sm">
                <svg
                  viewBox="0 0 64 64"
                  className="w-12 h-12 mx-auto text-muted"
                  fill="none"
                  aria-hidden="true"
                >
                  <rect
                    x="10"
                    y="18"
                    width="44"
                    height="30"
                    rx="6"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                  <path d="M10 26h44" stroke="currentColor" strokeWidth="1.5" />
                  <circle cx="19" cy="22" r="1.75" fill="#5E6AD2" />
                  <path
                    d="M22 36h20"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
                <div className="space-y-1">
                  <p className="text-[14px] font-medium text-zinc-200">
                    {activeFilters.length > 0 || workspaceStore.projectsSearchQuery.trim()
                      ? 'No projects match your filters'
                      : 'No active projects yet'}
                  </p>
                  <p className="text-[13px] text-muted">
                    {activeFilters.length > 0 || workspaceStore.projectsSearchQuery.trim()
                      ? 'Adjust your filters or search query to see more projects.'
                      : 'Group related issues and track milestones in one place.'}
                  </p>
                </div>
                {activeFilters.length > 0 || workspaceStore.projectsSearchQuery.trim() ? (
                  <button
                    type="button"
                    onClick={() => workspaceStore.clearProjectFilters()}
                    className="h-8 px-3.5 rounded-[6px] bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-[12px] font-medium text-zinc-200 cursor-pointer"
                  >
                    Clear filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => workspaceStore.setCreateProjectOpen(true)}
                    className="h-8 px-3.5 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] text-[12px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create first project</span>
                  </button>
                )}
              </div>
            </div>
          ) : display.layoutMode === 'board' ? (
            <div className="flex-1 overflow-x-auto overflow-y-hidden p-5">
              <div className="h-full flex items-stretch gap-4 min-w-max">
                {groups.map((group) => (
                  <div
                    key={group.key}
                    className="w-[292px] flex flex-col min-h-0 rounded-[8px] bg-[#16161A]/80 border border-white/[0.06]"
                  >
                    <div className="h-10 px-3 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-2 min-w-0">
                        {group.color && (
                          <span
                            className="w-2 h-2 rounded-[2px] shrink-0"
                            style={{ backgroundColor: group.color }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="text-[12px] font-medium text-zinc-200 truncate">
                          {group.label}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-muted shrink-0">
                          {group.projects.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`Add project to ${group.label}`}
                        title={`Add project to ${group.label}`}
                        onClick={() =>
                          workspaceStore.openCreateProjectWithDefaults(group.defaults)
                        }
                        className="p-1 rounded-[4px] text-muted hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                      {group.projects.map(renderBoardCard)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* Table Header (matching Linear column order) */}
              <div className="h-8 px-5 border-b border-white/[0.05] flex items-center gap-4 text-[11px] font-medium text-muted shrink-0 bg-[#131316]/80">
                <div className="flex-1 min-w-0">Name</div>
                {visibleProps.has('health') && (
                  <div className="hidden sm:block w-[144px] shrink-0">Health</div>
                )}
                {visibleProps.has('priority') && (
                  <div className="w-[56px] shrink-0 text-center">Priority</div>
                )}
                {visibleProps.has('targetDate') && (
                  <div className="hidden md:block w-[108px] shrink-0">Target date</div>
                )}
                {visibleProps.has('issues') && (
                  <div className="w-[56px] shrink-0 text-right">Issues</div>
                )}
                {visibleProps.has('status') && (
                  <div className="w-[144px] shrink-0 text-right">Status</div>
                )}
              </div>

              {/* Project Rows (flat or grouped) */}
              <div className="flex-1 overflow-y-auto">
                {!isGrouped
                  ? projects.map(renderProjectRow)
                  : groups.map((group) => {
                      const collapsed = collapsedGroups.has(group.key);
                      return (
                        <div key={group.key}>
                          <div className="h-[42px] px-5 bg-[#19191E] border-y border-white/[0.04] flex items-center justify-between gap-2 sticky top-0 z-10">
                            <button
                              type="button"
                              onClick={() => toggleGroupCollapsed(group.key)}
                              aria-expanded={!collapsed}
                              className="flex items-center gap-2 min-w-0 text-[12px] font-medium text-zinc-200 hover:text-white cursor-pointer"
                            >
                              {collapsed ? (
                                <ChevronRight className="w-3.5 h-3.5 text-muted shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0" />
                              )}
                              {group.color && (
                                <span
                                  className="w-2 h-2 rounded-[2px] shrink-0"
                                  style={{ backgroundColor: group.color }}
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate">{group.label}</span>
                              <span className="text-[11px] font-mono tabular-nums text-muted shrink-0">
                                {group.projects.length}
                              </span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Add project to ${group.label}`}
                              title={`Add project to ${group.label}`}
                              onClick={() =>
                                workspaceStore.openCreateProjectWithDefaults(
                                  group.defaults
                                )
                              }
                              className="p-1 rounded-[4px] text-muted hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {!collapsed && group.projects.map(renderProjectRow)}
                        </div>
                      );
                    })}
              </div>
            </>
          )}
        </div>

        {workspaceStore.projectsDetailsOpen && <ProjectsViewDetailsDrawer />}
      </div>
    </div>
  );
});
