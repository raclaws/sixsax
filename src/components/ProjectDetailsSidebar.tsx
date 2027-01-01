import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Calendar,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Link2,
  ListFilter,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  PRIORITY_META,
  PROJECT_HEALTH_META,
} from '../data/seed';
import { formatShortDate, workspaceStore } from '../store/workspaceStore';
import { Project } from '../types/issue';
import {
  KbdTokens,
  MilestoneDiamondIcon,
  PriorityIcon,
  ProjectHealthIcon,
  ProjectStatusIcon,
} from './Icons';
import { DatePickerField } from './ui/DatePicker';
import { ProjectBadge } from './ui/ProjectIconPicker';
import { toDateInputValue } from './ui/SharedPrimitives';

interface ProjectDetailsSidebarProps {
  project: Project;
  onJumpToUpdateComposer?: () => void;
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export const ProjectDetailsSidebar = observer(function ProjectDetailsSidebar({
  project,
  onJumpToUpdateComposer,
}: ProjectDetailsSidebarProps) {
  const [propsOpen, setPropsOpen] = useState(true);
  const [milestonesOpen, setMilestonesOpen] = useState(true);
  const [progressOpen, setProgressOpen] = useState(true);
  const [resourcesOpen, setResourcesOpen] = useState(true);

  const [breakdownTab, setBreakdownTab] = useState<'assignees' | 'labels' | 'milestones'>('assignees');

  const [addingMilestone, setAddingMilestone] = useState(false);
  const [msTitle, setMsTitle] = useState('');
  const [msDate, setMsDate] = useState('');
  const [editingMsId, setEditingMsId] = useState<string | null>(null);
  const [editMsTitle, setEditMsTitle] = useState('');
  const [editMsDate, setEditMsDate] = useState('');
  const [openMsMenuId, setOpenMsMenuId] = useState<string | null>(null);

  const [addingResource, setAddingResource] = useState(false);
  const [resUrl, setResUrl] = useState('');
  const [resTitle, setResTitle] = useState('');

  const stats = workspaceStore.getProjectStats(project.id);
  const statusDef = workspaceStore.getProjectStatusDef(project.status);
  const health = project.health ?? null;
  const resources = project.resources ?? [];
  const nextIncompleteId = project.milestones.find((m) => !m.completed)?.id ?? null;

  const projectIssues = workspaceStore.allIssuesSorted.filter(
    (i) => i.projectId === project.id && i.statusCategory !== 'canceled'
  );
  const noMilestoneCount = projectIssues.filter((i) => !i.milestoneId).length;

  // Per-label counts for Progress breakdown
  const labelBreakdown = (() => {
    const counts = new Map<string, { id: string; name: string; color: string; total: number; done: number }>();
    for (const iss of projectIssues) {
      for (const lblId of iss.labels) {
        const def = workspaceStore.labelsById.get(lblId);
        if (!def) continue;
        const curr = counts.get(lblId) ?? {
          id: def.id,
          name: def.name,
          color: def.color,
          total: 0,
          done: 0,
        };
        curr.total++;
        if (iss.statusCategory === 'completed') curr.done++;
        counts.set(lblId, curr);
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.total - a.total);
  })();

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim()) return;
    const targetDate = msDate ? new Date(`${msDate}T23:59:59`).getTime() : null;
    workspaceStore.createMilestone(project.id, {
      title: msTitle,
      targetDate,
    });
    setMsTitle('');
    setMsDate('');
    setAddingMilestone(false);
  };

  const handleSaveEditMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMsId || !editMsTitle.trim()) return;
    workspaceStore.updateMilestone(project.id, editingMsId, {
      title: editMsTitle,
      targetDate: editMsDate ? new Date(`${editMsDate}T23:59:59`).getTime() : null,
    });
    setEditingMsId(null);
  };

  const handleAddResource = (e: React.FormEvent) => {
    e.preventDefault();
    const added = workspaceStore.addProjectResource(project.id, resTitle, resUrl);
    if (added) {
      setResUrl('');
      setResTitle('');
      setAddingResource(false);
    }
  };

  // Trajectory SVG coordinates
  const scopeRatio = stats.total > 0 ? 1 : 0;
  const startedRatio =
    stats.total > 0 ? Math.min(1, (stats.done + stats.inProgress) / stats.total) : 0;
  const completedRatio = stats.total > 0 ? Math.min(1, stats.done / stats.total) : 0;
  const nowX = project.targetDate ? 170 : 230;
  const chartBottom = 56;
  const chartTop = 8;
  const spanY = chartBottom - chartTop;
  const scopeY = chartBottom - scopeRatio * spanY;
  const startedY = chartBottom - startedRatio * spanY;
  const completedY = chartBottom - completedRatio * spanY;

  return (
    <aside
      aria-label="Project details"
      className="w-[288px] shrink-0 border-l border-white/[0.05] bg-[#131316] p-4 flex flex-col justify-between overflow-y-auto"
    >
      <div className="space-y-4">
        {/* Properties Section */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPropsOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <span>Properties</span>
              {propsOpen ? (
                <ChevronDown className="w-3 h-3 text-muted" />
              ) : (
                <ChevronRight className="w-3 h-3 text-muted" />
              )}
            </button>
            <button
              type="button"
              onClick={() => workspaceStore.toggleProjectDetailsSidebar()}
              title="Hide project details (⌘I)"
              aria-label="Hide project details"
              className="p-1 -mr-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {propsOpen && (
            <div className="space-y-2">
              {workspaceStore.domains.length > 1 && (() => {
                const domain = workspaceStore.getDomain(project.domainId);
                return (
                  <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-7">
                    <span className="text-[12px] text-muted">Domain</span>
                    <button
                      type="button"
                      onClick={() => workspaceStore.openPicker('projectDomain', project.id)}
                      className="h-7 px-2 -mx-2 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center justify-between gap-2 text-[12px] text-zinc-200 cursor-pointer min-w-0"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <ProjectBadge
                          color={domain.color}
                          icon={domain.icon}
                          fallbackKey={domain.id}
                          size="xs"
                        />
                        <span className="truncate">{domain.name}</span>
                        <span className="text-[10px] font-mono text-muted shrink-0">
                          {domain.key}
                        </span>
                      </span>
                    </button>
                  </div>
                );
              })()}
              <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-7">
                <span className="text-[12px] text-muted">Status</span>
                <button
                  type="button"
                  onClick={() => workspaceStore.openPicker('projectStatus', project.id)}
                  className="h-7 px-2 -mx-2 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center justify-between gap-2 text-[12px] text-zinc-200 cursor-pointer min-w-0"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <ProjectStatusIcon
                      status={project.status}
                      category={statusDef.category}
                      color={statusDef.color}
                      className="w-3.5 h-3.5 shrink-0"
                    />
                    <span className="truncate">{statusDef.name}</span>
                  </span>
                  <KbdTokens tokens={['S']} />
                </button>
              </div>

              <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-7">
                <span className="text-[12px] text-muted">Health</span>
                <button
                  type="button"
                  onClick={() => {
                    if (workspaceStore.projectTab !== 'overview') {
                      workspaceStore.setProjectTab('overview');
                    }
                    onJumpToUpdateComposer?.();
                  }}
                  title="Post a health update"
                  className="h-7 px-2 -mx-2 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center gap-2 text-[12px] cursor-pointer min-w-0"
                >
                  <ProjectHealthIcon health={health} className="w-3.5 h-3.5 shrink-0" />
                  <span
                    className={`truncate ${
                      health ? PROJECT_HEALTH_META[health].textClass : 'text-muted'
                    }`}
                  >
                    {health ? PROJECT_HEALTH_META[health].label : 'No update'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-7">
                <span className="text-[12px] text-muted">Priority</span>
                <button
                  type="button"
                  onClick={() => workspaceStore.openPicker('projectPriority', project.id)}
                  className="h-7 px-2 -mx-2 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center justify-between gap-2 text-[12px] text-zinc-200 cursor-pointer min-w-0"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <PriorityIcon priority={project.priority} className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{PRIORITY_META[project.priority].label}</span>
                  </span>
                  <KbdTokens tokens={['P', 'P']} />
                </button>
              </div>

              <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-7">
                <span className="text-[12px] text-muted">Start date</span>
                <div className="group/prop flex items-center gap-1 min-w-0">
                  <DatePickerField
                    valueStr={toDateInputValue(project.startDate ?? null)}
                    ariaLabel="Project start date"
                    placeholder="Set start date"
                    align="right"
                    className="flex-1 min-w-0"
                    onChange={(_ts, ds) => {
                      workspaceStore.updateProject(project.id, {
                        startDate: ds ? new Date(`${ds}T00:00:00`).getTime() : null,
                      });
                    }}
                  />
                  {project.startDate ? (
                    <button
                      type="button"
                      title="Clear start date"
                      onClick={() => workspaceStore.updateProject(project.id, { startDate: null })}
                      className="p-1 rounded text-muted hover:text-zinc-200 hover:bg-white/[0.06] opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-[84px_1fr] items-center gap-2 min-h-7">
                <span className="text-[12px] text-muted">Target date</span>
                <div className="group/prop flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => workspaceStore.openPicker('projectTargetDate', project.id)}
                    className="flex-1 min-w-0 h-7 px-2 -ml-2 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center justify-between gap-1.5 text-[12px] text-zinc-200 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Calendar className="w-3.5 h-3.5 text-muted shrink-0" />
                      <span className="font-mono tabular-nums truncate">
                        {project.targetDate ? formatShortDate(project.targetDate) : 'Set date'}
                      </span>
                    </span>
                    <KbdTokens tokens={['⇧', 'D']} />
                  </button>
                  {project.targetDate ? (
                    <button
                      type="button"
                      title="Clear target date"
                      onClick={() => workspaceStore.updateProject(project.id, { targetDate: null })}
                      className="p-1 rounded text-muted hover:text-zinc-200 hover:bg-white/[0.06] opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="pt-1.5 border-t border-white/[0.05] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] text-muted">Labels</span>
                  <button
                    type="button"
                    onClick={() => workspaceStore.openPicker('projectLabels', project.id)}
                    className="h-6 px-1.5 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer"
                  >
                    <span>Edit</span>
                    <KbdTokens tokens={['L']} />
                  </button>
                </div>
                {project.labels.length > 0 ? (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-zinc-300">
                    {project.labels.map((lblId) => {
                      const lbl = workspaceStore.labelsById.get(lblId);
                      if (!lbl) return null;
                      return (
                        <span key={lbl.id} className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-[2px]"
                            style={{ backgroundColor: lbl.color }}
                          />
                          <span>{lbl.name}</span>
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-[12px] text-muted">No project labels</div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Authoritative Milestones Section */}
        <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setMilestonesOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <span>Milestones</span>
              {milestonesOpen ? (
                <ChevronDown className="w-3 h-3 text-muted" />
              ) : (
                <ChevronRight className="w-3 h-3 text-muted" />
              )}
              {project.milestones.length > 0 && (
                <span className="font-mono text-[10px] tabular-nums text-muted ml-1">
                  {project.milestones.filter((m) => m.completed).length}/
                  {project.milestones.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setMilestonesOpen(true);
                setAddingMilestone((v) => !v);
              }}
              aria-label="Add milestone"
              title="Add milestone"
              className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {milestonesOpen && (
            <div className="space-y-1.5">
              {project.milestones.length > 0 ? (
                <div className="space-y-0.5">
                  {project.milestones.map((ms, idx) => {
                    const msStats = workspaceStore.getMilestoneStats(project.id, ms.id);
                    const isNextActive = ms.id === nextIncompleteId;
                    const isEditing = editingMsId === ms.id;
                    const isMenuOpen = openMsMenuId === ms.id;
                    const diamondState: 'completed' | 'active' | 'upcoming' =
                      ms.completed || (msStats.total > 0 && msStats.progressPct >= 100)
                        ? 'completed'
                        : isNextActive
                          ? 'active'
                          : 'upcoming';

                    if (isEditing) {
                      return (
                        <form
                          key={ms.id}
                          onSubmit={handleSaveEditMilestone}
                          className="p-2 rounded-[6px] bg-[#16161A] border border-white/[0.08] space-y-1.5"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editMsTitle}
                            onChange={(e) => setEditMsTitle(e.target.value)}
                            aria-label="Edit milestone title"
                            className="w-full h-7 px-2 rounded bg-[#0E0E10] border border-[#5E6AD2]/70 text-[12px] text-zinc-100 focus:outline-none"
                          />
                          <DatePickerField
                            valueStr={editMsDate}
                            ariaLabel="Edit milestone target date"
                            placeholder="Target date"
                            align="right"
                            className="w-full"
                            onChange={(_ts, ds) => setEditMsDate(ds)}
                          />
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingMsId(null)}
                              className="h-6 px-2 rounded text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="h-6 px-2.5 rounded bg-[#5E6AD2] text-[11px] font-medium text-white cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </form>
                      );
                    }

                    return (
                      <div key={ms.id} className="relative">
                        <div
                          title={`${ms.title} — ${msStats.total} total · ${msStats.inProgress} started · ${msStats.done} completed`}
                          className={`group/ms h-7 px-1.5 -mx-1.5 rounded-[5px] flex items-center justify-between gap-1.5 text-[12px] transition-colors ${
                            workspaceStore.activeMilestoneFilterId === ms.id
                              ? 'bg-[#5E6AD2]/15 text-zinc-100'
                              : isNextActive
                                ? 'bg-amber-500/[0.05] hover:bg-amber-500/[0.09]'
                                : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() =>
                                workspaceStore.updateMilestone(project.id, ms.id, {
                                  completed: !ms.completed,
                                })
                              }
                              title={ms.completed ? 'Mark incomplete' : 'Mark complete'}
                              aria-label={
                                ms.completed
                                  ? `Mark ${ms.title} incomplete`
                                  : `Mark ${ms.title} complete`
                              }
                              className="shrink-0 flex items-center justify-center cursor-pointer"
                            >
                              <MilestoneDiamondIcon
                                state={diamondState}
                                className="w-3.5 h-3.5"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                workspaceStore.filterIssuesByMilestone(project.id, ms.id)
                              }
                              title={`${ms.title} — ${msStats.total} total · ${msStats.inProgress} started · ${msStats.done} completed`}
                              className={`truncate text-left cursor-pointer hover:text-white ${
                                ms.completed
                                  ? 'text-muted'
                                  : isNextActive
                                    ? 'text-zinc-100 font-medium'
                                    : 'text-zinc-300'
                              }`}
                            >
                              {ms.title}
                            </button>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="font-mono text-[10px] tabular-nums text-muted whitespace-nowrap">
                              {msStats.progressPct}% of {msStats.total}
                            </span>
                            <button
                              type="button"
                              aria-label="View issues"
                              title="See issues in milestone"
                              onClick={() =>
                                workspaceStore.filterIssuesByMilestone(project.id, ms.id)
                              }
                              className="p-0.5 rounded text-muted hover:text-zinc-100 opacity-55 hover:opacity-100 focus:opacity-100 cursor-pointer"
                            >
                              <ListFilter className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Actions for ${ms.title}`}
                              title="Milestone actions"
                              onClick={() =>
                                setOpenMsMenuId((curr) => (curr === ms.id ? null : ms.id))
                              }
                              className="p-0.5 rounded text-muted hover:text-zinc-100 opacity-55 hover:opacity-100 focus:opacity-100 cursor-pointer"
                            >
                              <MoreHorizontal className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {isMenuOpen && (
                          <div
                            role="menu"
                            aria-label={`${ms.title} menu`}
                            className="absolute right-0 top-7 z-30 w-[164px] py-1 rounded-[7px] bg-[#1C1C21] border border-white/[0.12] cadence-overlay cadence-overlay-in text-[12px]"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMsMenuId(null);
                                workspaceStore.filterIssuesByMilestone(project.id, ms.id);
                              }}
                              className="w-full h-7 px-2.5 flex items-center gap-2 text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                            >
                              <ListFilter className="w-3 h-3 text-muted" />
                              <span>See issues</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMsMenuId(null);
                                setEditingMsId(ms.id);
                                setEditMsTitle(ms.title);
                                setEditMsDate(toDateInputValue(ms.targetDate));
                              }}
                              className="w-full h-7 px-2.5 flex items-center gap-2 text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3 text-muted" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={idx === 0}
                              onClick={() => {
                                setOpenMsMenuId(null);
                                workspaceStore.moveMilestone(project.id, ms.id, -1);
                              }}
                              className="w-full h-7 px-2.5 flex items-center gap-2 text-zinc-200 hover:bg-white/[0.06] disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3 text-muted" />
                              <span>Move up</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={idx === project.milestones.length - 1}
                              onClick={() => {
                                setOpenMsMenuId(null);
                                workspaceStore.moveMilestone(project.id, ms.id, 1);
                              }}
                              className="w-full h-7 px-2.5 flex items-center gap-2 text-zinc-200 hover:bg-white/[0.06] disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3 text-muted" />
                              <span>Move down</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMsMenuId(null);
                                workspaceStore.updateMilestone(project.id, ms.id, {
                                  completed: !ms.completed,
                                });
                              }}
                              className="w-full h-7 px-2.5 flex items-center gap-2 text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                            >
                              <MilestoneDiamondIcon
                                state={ms.completed ? 'upcoming' : 'completed'}
                                className="w-3 h-3"
                              />
                              <span>{ms.completed ? 'Mark incomplete' : 'Complete'}</span>
                            </button>
                            <div className="my-1 border-t border-white/[0.06]" />
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMsMenuId(null);
                                workspaceStore.deleteMilestone(project.id, ms.id);
                              }}
                              className="w-full h-7 px-2.5 flex items-center gap-2 text-red-300 hover:bg-red-500/15 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() =>
                      workspaceStore.filterIssuesByMilestone(project.id, '__none__')
                    }
                    className={`w-full h-7 px-1.5 -mx-1.5 rounded-[5px] flex items-center justify-between text-[11px] transition-colors cursor-pointer ${
                      workspaceStore.activeMilestoneFilterId === '__none__'
                        ? 'bg-[#5E6AD2]/15 text-zinc-100'
                        : 'text-muted hover:text-zinc-200 hover:bg-white/[0.04]'
                    }`}
                  >
                    <span>No milestone</span>
                    <span className="font-mono tabular-nums">{noMilestoneCount}</span>
                  </button>
                </div>
              ) : !addingMilestone ? (
                <div className="text-[12px] text-muted leading-relaxed">
                  Add milestones to organize work within your project and break it into granular stages.
                </div>
              ) : null}

              {addingMilestone && (
                <form
                  onSubmit={handleAddMilestone}
                  className="p-2.5 rounded-[6px] bg-[#16161A] border border-white/[0.08] space-y-2"
                >
                  <input
                    type="text"
                    autoFocus
                    value={msTitle}
                    onChange={(e) => setMsTitle(e.target.value)}
                    placeholder="Milestone name..."
                    aria-label="New milestone name"
                    className="w-full h-7 px-2 rounded bg-[#0E0E10] border border-[#5E6AD2]/70 text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
                  />
                  <DatePickerField
                    valueStr={msDate}
                    ariaLabel="New milestone target date"
                    placeholder="Target date"
                    align="right"
                    className="w-full"
                    onChange={(_ts, ds) => setMsDate(ds)}
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingMilestone(false);
                        setMsTitle('');
                        setMsDate('');
                      }}
                      className="h-6 px-2 rounded text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="h-6 px-2.5 rounded bg-[#5E6AD2] text-[11px] font-medium text-white cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Progress Section (Scope / Started / Completed + Trajectory + Breakdown) */}
        <div className="pt-4 border-t border-white/[0.06] space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setProgressOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <span>Progress</span>
              {progressOpen ? (
                <ChevronDown className="w-3 h-3 text-muted" />
              ) : (
                <ChevronRight className="w-3 h-3 text-muted" />
              )}
            </button>
            <span className="font-mono text-[11px] tabular-nums text-zinc-300">
              {stats.progressPct}%
            </span>
          </div>

          {progressOpen && (
            <div className="space-y-3">
              {/* Scope / Started / Completed 3-Column Metrics */}
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted">
                    <span className="w-1.5 h-1.5 rounded-[2px] bg-zinc-400 shrink-0" />
                    <span>Scope</span>
                  </div>
                  <div className="text-[14px] font-semibold font-mono tabular-nums text-zinc-100">
                    {stats.total}
                  </div>
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted">
                    <span className="w-1.5 h-1.5 rounded-[2px] bg-amber-400 shrink-0" />
                    <span>Started</span>
                  </div>
                  <div className="text-[14px] font-semibold font-mono tabular-nums text-zinc-100">
                    {stats.inProgress}
                  </div>
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted">
                    <span className="w-1.5 h-1.5 rounded-[2px] bg-[#5E6AD2] shrink-0" />
                    <span>Completed</span>
                  </div>
                  <div className="text-[14px] font-semibold font-mono tabular-nums text-zinc-100">
                    {stats.done}
                  </div>
                </div>
              </div>

              {/* Trajectory Chart vs Target Date */}
              <div className="space-y-1">
                <svg
                  viewBox="0 0 240 64"
                  className="w-full h-16 overflow-visible"
                  aria-label="Project trajectory chart"
                >
                  <line
                    x1="0"
                    y1={chartBottom}
                    x2="240"
                    y2={chartBottom}
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="1"
                  />
                  {/* Scope line */}
                  <path
                    d={`M 4 ${chartBottom} Q ${nowX * 0.45} ${scopeY}, ${nowX} ${scopeY}`}
                    fill="none"
                    stroke="rgba(161,161,170,0.45)"
                    strokeWidth="1.25"
                  />
                  {/* Started line */}
                  <path
                    d={`M 4 ${chartBottom} Q ${nowX * 0.5} ${startedY}, ${nowX} ${startedY}`}
                    fill="none"
                    stroke="#FBBF24"
                    strokeWidth="1.5"
                  />
                  {/* Completed area & line */}
                  <path
                    d={`M 4 ${chartBottom} Q ${nowX * 0.55} ${completedY}, ${nowX} ${completedY} L ${nowX} ${chartBottom} Z`}
                    fill="rgba(94,106,210,0.16)"
                  />
                  <path
                    d={`M 4 ${chartBottom} Q ${nowX * 0.55} ${completedY}, ${nowX} ${completedY}`}
                    fill="none"
                    stroke="#5E6AD2"
                    strokeWidth="1.75"
                  />
                  <circle cx={nowX} cy={completedY} r="2.5" fill="#5E6AD2" />
                  <circle cx={nowX} cy={startedY} r="2" fill="#FBBF24" />
                  {project.targetDate && (
                    <line
                      x1="236"
                      y1={chartTop}
                      x2="236"
                      y2={chartBottom}
                      stroke="rgba(255,255,255,0.16)"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                  )}
                </svg>
                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-muted">
                  <span>
                    {project.startDate ? formatShortDate(project.startDate) : 'Start'}
                  </span>
                  <span>Today</span>
                  <span>
                    {project.targetDate ? formatShortDate(project.targetDate) : 'Open'}
                  </span>
                </div>
              </div>

              {/* Breakdown Selector: Assignees / Labels / Milestones */}
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.06]">
                {(['assignees', 'labels', 'milestones'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setBreakdownTab(tab)}
                    className={`h-6 rounded-[4px] text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                      breakdownTab === tab
                        ? 'bg-white/[0.1] text-zinc-100'
                        : 'text-muted hover:text-zinc-300'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {breakdownTab === 'assignees' && (
                <div className="space-y-1.5 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-300">Solo workspace</span>
                    <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                      {stats.progressPct}% of {stats.total}
                    </span>
                  </div>
                  {stats.overdue > 0 && (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted">Overdue / Today</span>
                      <span className="font-mono tabular-nums text-red-400">
                        {stats.overdue}
                      </span>
                    </div>
                  )}
                  {stats.pointsTotal > 0 && (
                    <div className="flex items-center justify-between pt-1 border-t border-white/[0.04]">
                      <span className="text-muted">Estimate points</span>
                      <span className="font-mono tabular-nums text-zinc-300">
                        {stats.pointsDone}/{stats.pointsTotal} pts
                      </span>
                    </div>
                  )}
                </div>
              )}

              {breakdownTab === 'labels' && (
                <div className="space-y-1.5 text-[12px]">
                  {labelBreakdown.length === 0 ? (
                    <div className="text-muted text-[11px]">
                      No labeled issues in this project
                    </div>
                  ) : (
                    labelBreakdown.map((item) => (
                      <div key={item.id} className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-zinc-300 truncate">
                          <span
                            className="w-1.5 h-1.5 rounded-[2px] shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-zinc-400 shrink-0">
                          {item.done}/{item.total}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {breakdownTab === 'milestones' && (
                <div className="space-y-1.5 text-[12px]">
                  {project.milestones.length === 0 ? (
                    <div className="text-muted text-[11px]">No milestones defined</div>
                  ) : (
                    project.milestones.map((ms) => {
                      const msStats = workspaceStore.getMilestoneStats(project.id, ms.id);
                      return (
                        <div key={ms.id} className="flex items-center justify-between gap-2">
                          <span className="text-zinc-300 truncate">{ms.title}</span>
                          <span className="font-mono text-[11px] tabular-nums text-zinc-400 shrink-0">
                            {msStats.done}/{msStats.total} ({msStats.progressPct}%)
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Resources / External Links */}
        <div className="pt-4 border-t border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setResourcesOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <span>Resources</span>
              {resourcesOpen ? (
                <ChevronDown className="w-3 h-3 text-muted" />
              ) : (
                <ChevronRight className="w-3 h-3 text-muted" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setResourcesOpen(true);
                setAddingResource((v) => !v);
              }}
              className="h-6 px-1.5 rounded-[5px] hover:bg-white/[0.06] text-[11px] text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add link</span>
            </button>
          </div>

          {resourcesOpen && (
            <>
              {resources.length > 0 ? (
                <div className="space-y-1">
                  {resources.map((res) => (
                    <div
                      key={res.id}
                      className="group/res h-7 px-2 -mx-2 rounded-[5px] hover:bg-white/[0.04] flex items-center justify-between gap-2 text-[12px]"
                    >
                      <a
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 min-w-0 flex-1 text-zinc-300 hover:text-white"
                      >
                        <Link2 className="w-3.5 h-3.5 text-[#7C86E8] shrink-0" />
                        <span className="truncate">{res.title}</span>
                        <span className="text-[10px] font-mono text-muted shrink-0">
                          {getHostname(res.url)}
                        </span>
                        <ExternalLink className="w-3 h-3 text-muted shrink-0" />
                      </a>
                      <button
                        type="button"
                        aria-label={`Remove resource ${res.title}`}
                        onClick={() => workspaceStore.deleteProjectResource(project.id, res.id)}
                        className="p-1 rounded text-muted hover:text-red-300 opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : !addingResource ? (
                <div className="text-[12px] text-muted">No attached links or specs</div>
              ) : null}

              {addingResource && (
                <form onSubmit={handleAddResource} className="space-y-1.5 pt-1">
                  <input
                    type="url"
                    autoFocus
                    required
                    value={resUrl}
                    onChange={(e) => setResUrl(e.target.value)}
                    placeholder="https://..."
                    aria-label="Resource URL"
                    className="w-full h-7 px-2.5 rounded-[5px] bg-[#16161A] border border-white/[0.1] focus:border-[#5E6AD2]/70 text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
                  />
                  <input
                    type="text"
                    value={resTitle}
                    onChange={(e) => setResTitle(e.target.value)}
                    placeholder="Label (optional, e.g. PRD or Figma)"
                    aria-label="Resource title"
                    className="w-full h-7 px-2.5 rounded-[5px] bg-[#16161A] border border-white/[0.1] focus:border-[#5E6AD2]/70 text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingResource(false);
                        setResUrl('');
                        setResTitle('');
                      }}
                      className="h-6 px-2 rounded-[5px] text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="h-6 px-2.5 rounded-[5px] bg-[#5E6AD2] hover:bg-[#6A76DE] text-[11px] font-medium text-white cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>

      {/* Footer Lifecycle Actions */}
      <div className="pt-4 mt-4 border-t border-white/[0.06] space-y-1">
        <button
          type="button"
          onClick={() => workspaceStore.saveProjectAsTemplate(project.id)}
          className="w-full h-8 px-2.5 rounded-[6px] flex items-center gap-2 text-[12px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition-colors cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Save as template</span>
        </button>

        <button
          type="button"
          onClick={() =>
            workspaceStore.updateProject(project.id, {
              archived: !project.archived,
            })
          }
          className="w-full h-8 px-2.5 rounded-[6px] flex items-center gap-2 text-[12px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition-colors cursor-pointer"
        >
          {project.archived ? (
            <RotateCcw className="w-3.5 h-3.5" />
          ) : (
            <Archive className="w-3.5 h-3.5" />
          )}
          <span>{project.archived ? 'Restore project' : 'Archive project'}</span>
        </button>

        <button
          type="button"
          onClick={() => workspaceStore.deleteProject(project.id)}
          className="w-full h-8 px-2.5 rounded-[6px] flex items-center gap-2 text-[12px] text-zinc-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete project</span>
        </button>
      </div>
    </aside>
  );
});
