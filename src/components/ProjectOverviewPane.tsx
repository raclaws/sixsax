import { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  SquarePen,
  Trash2,
} from 'lucide-react';
import {
  PRIORITY_META,
  PROJECT_HEALTH_META,
} from '../data/seed';
import { formatShortDate, workspaceStore } from '../store/workspaceStore';
import { Project, ProjectHealth } from '../types/issue';
import {
  MilestoneDiamondIcon,
  PriorityIcon,
  ProjectHealthIcon,
  ProjectStatusIcon,
} from './Icons';
import { ProjectDetailsSidebar } from './ProjectDetailsSidebar';
import { RichTextBody } from './RichTextBody';
import { DatePickerField } from './ui/DatePicker';
import { ProjectBadge, ProjectIconColorPopover } from './ui/ProjectIconPicker';

interface ProjectOverviewPaneProps {
  project: Project;
}

const HEALTH_CHOICES: ProjectHealth[] = ['on_track', 'at_risk', 'off_track'];

export const ProjectOverviewPane = observer(function ProjectOverviewPane({
  project,
}: ProjectOverviewPaneProps) {
  const [titleDraft, setTitleDraft] = useState(project.name);
  const [summaryDraft, setSummaryDraft] = useState(project.description);
  const [overviewDraft, setOverviewDraft] = useState(project.overview ?? '');
  const [editingOverview, setEditingOverview] = useState(false);
  const [editingColor, setEditingColor] = useState(false);

  const [updateHealth, setUpdateHealth] = useState<ProjectHealth>(
    project.health ?? 'on_track'
  );
  const [updateBody, setUpdateBody] = useState('');
  const [composingUpdate, setComposingUpdate] = useState(false);

  const [addingMilestone, setAddingMilestone] = useState(false);
  const [msTitle, setMsTitle] = useState('');
  const [msDate, setMsDate] = useState('');
  const [milestonesOpen, setMilestonesOpen] = useState(true);
  const [expandedMsIds, setExpandedMsIds] = useState<Set<string>>(() => new Set());
  const [msDescDrafts, setMsDescDrafts] = useState<Record<string, string>>({});

  const titleRef = useRef<HTMLInputElement>(null);
  const overviewTextareaRef = useRef<HTMLTextAreaElement>(null);
  const updateTextareaRef = useRef<HTMLTextAreaElement>(null);
  const lastRenameSignalRef = useRef(workspaceStore.projectRenameSignal);

  useEffect(() => {
    setTitleDraft(project.name);
    setSummaryDraft(project.description);
    setOverviewDraft(project.overview ?? '');
    setEditingOverview(false);
    setComposingUpdate(false);
    setAddingMilestone(false);
    setExpandedMsIds(new Set());
    setMsDescDrafts({});
    setUpdateHealth(project.health ?? 'on_track');
  }, [project.id]);

  useEffect(() => {
    setTitleDraft(project.name);
    setSummaryDraft(project.description);
    setOverviewDraft(project.overview ?? '');
  }, [project.name, project.description, project.overview]);

  useEffect(() => {
    if (workspaceStore.projectRenameSignal !== lastRenameSignalRef.current) {
      lastRenameSignalRef.current = workspaceStore.projectRenameSignal;
      titleRef.current?.focus();
      titleRef.current?.select();
    }
  }, [workspaceStore.projectRenameSignal]);

  useEffect(() => {
    if (editingOverview && overviewTextareaRef.current) {
      const el = overviewTextareaRef.current;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  }, [editingOverview]);

  useEffect(() => {
    if (composingUpdate) {
      updateTextareaRef.current?.focus();
    }
  }, [composingUpdate]);

  const statusDef = workspaceStore.getProjectStatusDef(project.status);
  const updates = project.updates ?? [];
  const nextIncompleteMsId = project.milestones.find((m) => !m.completed)?.id ?? null;

  const toggleMilestoneExpanded = (msId: string, currentDesc: string) => {
    setExpandedMsIds((prev) => {
      const next = new Set(prev);
      if (next.has(msId)) {
        next.delete(msId);
      } else {
        next.add(msId);
        setMsDescDrafts((drafts) =>
          drafts[msId] !== undefined ? drafts : { ...drafts, [msId]: currentDesc }
        );
      }
      return next;
    });
  };

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== project.name) {
      workspaceStore.updateProject(project.id, { name: trimmed });
    } else {
      setTitleDraft(project.name);
    }
  };

  const commitSummary = () => {
    if (summaryDraft !== project.description) {
      workspaceStore.updateProject(project.id, { description: summaryDraft });
    }
  };

  const commitOverview = () => {
    if (overviewDraft !== (project.overview ?? '')) {
      workspaceStore.updateProject(project.id, { overview: overviewDraft });
    }
  };

  const submitUpdate = () => {
    if (!updateBody.trim()) return;
    const posted = workspaceStore.addProjectUpdate(
      project.id,
      updateHealth,
      updateBody
    );
    if (posted) {
      setUpdateBody('');
      setComposingUpdate(false);
    }
  };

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

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      <div className="flex-1 overflow-y-auto px-10 py-9">
        <div className="max-w-[700px] mx-auto space-y-6">
          {/* Icon Swatch + Title + Summary + Inline Property Chips */}
          <div className="space-y-3.5">
            <div className="flex items-start gap-4">
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingColor((v) => !v)}
                  title="Change project icon and color"
                  aria-label="Change project icon and color"
                  className="w-10 h-10 rounded-[9px] border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ProjectBadge color={project.color} icon={project.icon} fallbackKey={project.id} size="lg" />
                </button>
                {editingColor && (
                  <div className="absolute left-0 top-12 z-40">
                    <ProjectIconColorPopover
                      color={project.color}
                      icon={project.icon}
                      onChangeColor={(c) => workspaceStore.updateProject(project.id, { color: c })}
                      onChangeIcon={(ic) => workspaceStore.updateProject(project.id, { icon: ic })}
                      onClose={() => setEditingColor(false)}
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <input
                ref={titleRef}
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                aria-label="Project title"
                className="w-full bg-transparent text-[22px] font-semibold text-zinc-100 leading-snug focus:outline-none"
              />

              <input
                type="text"
                value={summaryDraft}
                onChange={(e) => setSummaryDraft(e.target.value)}
                onBlur={commitSummary}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                placeholder="Add a short summary..."
                aria-label="Project summary"
                className="w-full bg-transparent text-[14px] text-zinc-400 placeholder:text-muted focus:text-zinc-200 focus:outline-none"
              />
            </div>

            {/* Inline Clickable Property Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => workspaceStore.openPicker('projectStatus', project.id)}
                className="h-7 px-2.5 rounded-[6px] bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] inline-flex items-center gap-1.5 text-[12px] text-zinc-200 cursor-pointer"
              >
                <ProjectStatusIcon
                  status={project.status}
                  category={statusDef.category}
                  color={statusDef.color}
                  className="w-3.5 h-3.5"
                />
                <span>{statusDef.name}</span>
              </button>

              <button
                type="button"
                onClick={() => workspaceStore.openPicker('projectPriority', project.id)}
                className="h-7 px-2.5 rounded-[6px] bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] inline-flex items-center gap-1.5 text-[12px] text-zinc-200 cursor-pointer"
              >
                <PriorityIcon priority={project.priority} className="w-3.5 h-3.5" />
                <span>{PRIORITY_META[project.priority].label}</span>
              </button>

              <button
                type="button"
                onClick={() => workspaceStore.openPicker('projectTargetDate', project.id)}
                className="h-7 px-2.5 rounded-[6px] bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] inline-flex items-center gap-1.5 text-[12px] font-mono tabular-nums text-zinc-300 cursor-pointer"
              >
                <Calendar className="w-3 h-3 text-muted" />
                <span>
                  {project.startDate && project.targetDate
                    ? `${formatShortDate(project.startDate)} → ${formatShortDate(project.targetDate)}`
                    : project.targetDate
                      ? formatShortDate(project.targetDate)
                      : 'Dates'}
                </span>
              </button>

              {project.health && (
                <button
                  type="button"
                  onClick={() => setComposingUpdate((v) => !v)}
                  className="h-7 px-2.5 rounded-[6px] bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] inline-flex items-center gap-1.5 text-[12px] cursor-pointer"
                >
                  <ProjectHealthIcon health={project.health} className="w-3.5 h-3.5" />
                  <span className={PROJECT_HEALTH_META[project.health].textClass}>
                    {PROJECT_HEALTH_META[project.health].label}
                  </span>
                </button>
              )}

              {project.labels.map((lblId) => {
                const lbl = workspaceStore.labelsById.get(lblId);
                if (!lbl) return null;
                return (
                  <button
                    key={lbl.id}
                    type="button"
                    onClick={() => workspaceStore.openPicker('projectLabels', project.id)}
                    className="h-7 px-2.5 rounded-[6px] bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] inline-flex items-center gap-1.5 text-[12px] text-zinc-300 cursor-pointer"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-[2px]"
                      style={{ backgroundColor: lbl.color }}
                    />
                    <span>{lbl.name}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => workspaceStore.openPicker('projectLabels', project.id)}
                title="Add project label (L)"
                aria-label="Edit project labels"
                className="h-7 w-7 rounded-[6px] hover:bg-white/[0.06] text-muted hover:text-zinc-200 inline-flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Centered Status Update Bar / Composer */}
          {composingUpdate ? (
            <div className="p-4 rounded-[8px] bg-[#16161A] border border-white/[0.08] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted">
                  Project health
                </span>
                <div className="inline-flex items-center p-0.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.08]">
                  {HEALTH_CHOICES.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setUpdateHealth(h)}
                      className={`h-6 px-2.5 rounded-[4px] inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        updateHealth === h
                          ? 'bg-white/[0.1] text-zinc-100'
                          : 'text-muted hover:text-zinc-300'
                      }`}
                    >
                      <ProjectHealthIcon health={h} className="w-3 h-3" />
                      <span>{PROJECT_HEALTH_META[h].label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                ref={updateTextareaRef}
                value={updateBody}
                onChange={(e) => setUpdateBody(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    submitUpdate();
                  }
                }}
                rows={3}
                aria-label="Project update body"
                placeholder="Share progress, completed milestones, risks, or next steps... (⌘↵ to post)"
                className="w-full p-3 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/60 text-[13px] text-zinc-200 placeholder:text-muted resize-y focus:outline-none"
              />

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setComposingUpdate(false);
                    setUpdateBody('');
                  }}
                  className="h-7 px-2.5 rounded-[6px] text-[12px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!updateBody.trim()}
                  onClick={submitUpdate}
                  className="h-7 px-3 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] disabled:opacity-40 text-[12px] font-medium text-white cursor-pointer"
                >
                  Post update
                </button>
              </div>
            </div>
          ) : updates.length === 0 ? (
            <button
              type="button"
              onClick={() => setComposingUpdate(true)}
              className="w-full h-10 px-4 rounded-[8px] border border-white/[0.08] bg-[#16161A] hover:bg-white/[0.03] flex items-center justify-center gap-2 text-[12px] font-medium text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer"
            >
              <SquarePen className="w-3.5 h-3.5 text-zinc-400" />
              <span>Write first project update</span>
            </button>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-zinc-400">
                  Latest update
                </span>
                <button
                  type="button"
                  onClick={() => setComposingUpdate(true)}
                  className="h-6 px-2.5 rounded-[5px] bg-[#5E6AD2]/15 hover:bg-[#5E6AD2]/25 border border-[#5E6AD2]/35 text-[11px] font-medium text-[#C7CDFC] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span>New update</span>
                </button>
              </div>
              {updates.map((upd) => (
                <div
                  key={upd.id}
                  className="group/upd px-3.5 py-2.5 rounded-[7px] bg-[#16161A] border border-white/[0.06] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-[12px]">
                      <ProjectHealthIcon health={upd.health} className="w-3.5 h-3.5" />
                      <span
                        className={`font-medium ${PROJECT_HEALTH_META[upd.health].textClass}`}
                      >
                        {PROJECT_HEALTH_META[upd.health].label}
                      </span>
                      <span className="text-muted" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-[11px] text-muted tabular-nums">
                        {new Date(upd.createdAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <button
                      type="button"
                      title="Delete update"
                      aria-label="Delete project update"
                      onClick={() =>
                        workspaceStore.deleteProjectUpdate(project.id, upd.id)
                      }
                      className="p-1 rounded text-muted hover:text-red-300 opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <RichTextBody
                    text={upd.body}
                    onToggleChecklist={(lineIdx) =>
                      workspaceStore.toggleChecklistInProjectUpdate(
                        project.id,
                        upd.id,
                        lineIdx
                      )
                    }
                    className="text-[13px]"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Description / Specification */}
          <section className="pt-4 border-t border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-[12px] font-medium text-zinc-400">
                Description
              </h2>
              {!editingOverview && (
                <button
                  type="button"
                  onClick={() => setEditingOverview(true)}
                  className="h-6 px-2 rounded-[5px] text-[11px] text-muted hover:text-zinc-100 hover:bg-white/[0.05] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              )}
            </div>

            {editingOverview ? (
              <div className="space-y-2">
                <textarea
                  ref={overviewTextareaRef}
                  value={overviewDraft}
                  onChange={(e) => setOverviewDraft(e.target.value)}
                  onBlur={() => {
                    commitOverview();
                    setEditingOverview(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      commitOverview();
                      setEditingOverview(false);
                    } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      commitOverview();
                      setEditingOverview(false);
                    }
                  }}
                  rows={7}
                  aria-label="Project overview specification"
                  placeholder="Write project scope, goals, architecture notes, and - [ ] checklists..."
                  className="w-full p-3.5 rounded-[7px] bg-[#16161A] border border-[#5E6AD2]/60 text-[14px] text-zinc-200 placeholder:text-muted leading-relaxed resize-y focus:outline-none"
                />
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span>Supports `code`, **bold**, *italic*, - [ ] checklists & URLs</span>
                  <span>⌘↵ or Esc to finish</span>
                </div>
              </div>
            ) : (
              <div className="rounded-[7px] -mx-2 px-2 py-1.5 hover:bg-white/[0.02] transition-colors">
                <RichTextBody
                  text={project.overview ?? ''}
                  placeholder="Add description..."
                  onToggleChecklist={(lineIdx) =>
                    workspaceStore.toggleChecklistInProjectOverview(project.id, lineIdx)
                  }
                  onActivateEdit={() => setEditingOverview(true)}
                />
              </div>
            )}
          </section>

          {/* Collapsible Milestones Accordion (shown when milestones exist; + Milestone trigger when empty) */}
          <section className="pt-4 border-t border-white/[0.06] space-y-2.5">
            {project.milestones.length > 0 && (
              <>
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setMilestonesOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium text-zinc-300 hover:text-zinc-100 cursor-pointer"
                  >
                    {milestonesOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-muted" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-muted" />
                    )}
                    <span>Milestones</span>
                    <span className="font-mono text-[11px] tabular-nums text-muted">
                      {project.milestones.filter((m) => m.completed).length}/
                      {project.milestones.length}
                    </span>
                  </button>
                </div>

                {milestonesOpen && (
                  <div className="rounded-[8px] border border-white/[0.06] bg-[#16161A] divide-y divide-white/[0.05] overflow-hidden">
                    {project.milestones.map((ms) => {
                      const msStats = workspaceStore.getMilestoneStats(project.id, ms.id);
                      const isExpanded = expandedMsIds.has(ms.id);
                      const diamondState: 'completed' | 'active' | 'upcoming' =
                        ms.completed || (msStats.total > 0 && msStats.progressPct >= 100)
                          ? 'completed'
                          : ms.id === nextIncompleteMsId
                            ? 'active'
                            : 'upcoming';
                      const descDraft = msDescDrafts[ms.id] ?? ms.description ?? '';

                      return (
                        <div key={ms.id}>
                          <div className="flex items-center justify-between gap-3 px-3.5 h-10 hover:bg-white/[0.03] transition-colors">
                            <button
                              type="button"
                              onClick={() =>
                                toggleMilestoneExpanded(ms.id, ms.description ?? '')
                              }
                              aria-expanded={isExpanded}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <MilestoneDiamondIcon
                                state={diamondState}
                                className="w-3.5 h-3.5 shrink-0"
                              />
                              <span
                                className={`text-[13px] truncate ${
                                  ms.completed
                                    ? 'text-muted'
                                    : diamondState === 'active'
                                      ? 'text-zinc-100 font-medium'
                                      : 'text-zinc-200'
                                }`}
                              >
                                {ms.title}
                              </span>
                              {ms.targetDate && (
                                <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-muted shrink-0">
                                  {formatShortDate(ms.targetDate)}
                                </span>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                workspaceStore.filterIssuesByMilestone(project.id, ms.id)
                              }
                              title="Filter issues by this milestone"
                              className="font-mono text-[11px] tabular-nums text-muted hover:text-zinc-200 shrink-0 cursor-pointer whitespace-nowrap"
                            >
                              {msStats.total} {msStats.total === 1 ? 'issue' : 'issues'} ·{' '}
                              {msStats.progressPct}%
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="px-3.5 pb-3 pt-1 pl-9 space-y-2.5 bg-[#0E0E10]/50 border-t border-white/[0.04]">
                              <textarea
                                value={descDraft}
                                onChange={(e) =>
                                  setMsDescDrafts((prev) => ({
                                    ...prev,
                                    [ms.id]: e.target.value,
                                  }))
                                }
                                onBlur={() => {
                                  if (descDraft !== (ms.description ?? '')) {
                                    workspaceStore.updateMilestone(project.id, ms.id, {
                                      description: descDraft,
                                    });
                                  }
                                }}
                                rows={2}
                                aria-label={`Description for ${ms.title}`}
                                placeholder="Add milestone scope or exit criteria..."
                                className="w-full p-2.5 rounded-[6px] bg-[#16161A] border border-white/[0.07] focus:border-[#5E6AD2]/60 text-[12px] text-zinc-200 placeholder:text-muted resize-y focus:outline-none"
                              />
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="text-muted font-mono tabular-nums">
                                  {msStats.done} completed · {msStats.inProgress} started ·{' '}
                                  {msStats.total} total
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      workspaceStore.updateMilestone(project.id, ms.id, {
                                        completed: !ms.completed,
                                      })
                                    }
                                    className="h-6 px-2 rounded-[5px] bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 cursor-pointer"
                                  >
                                    {ms.completed ? 'Reopen' : 'Mark complete'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      workspaceStore.filterIssuesByMilestone(
                                        project.id,
                                        ms.id
                                      )
                                    }
                                    className="h-6 px-2 rounded-[5px] text-[#7C86E8] hover:bg-[#5E6AD2]/15 cursor-pointer"
                                  >
                                    See issues
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {addingMilestone ? (
              <form
                onSubmit={handleAddMilestone}
                className="p-3.5 rounded-[8px] bg-[#16161A] border border-white/[0.08] space-y-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={msTitle}
                    onChange={(e) => setMsTitle(e.target.value)}
                    placeholder="Milestone name..."
                    aria-label="New milestone name"
                    className="flex-1 min-w-[180px] h-8 px-2.5 rounded-[6px] bg-[#0E0E10] border border-[#5E6AD2]/70 text-[13px] text-zinc-100 placeholder:text-muted focus:outline-none"
                  />
                  <DatePickerField
                    valueStr={msDate}
                    ariaLabel="New milestone target date"
                    placeholder="Target date"
                    align="right"
                    onChange={(_ts, ds) => setMsDate(ds)}
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAddingMilestone(false);
                      setMsTitle('');
                      setMsDate('');
                    }}
                    className="h-7 px-2.5 rounded-[5px] text-[12px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-7 px-3 rounded-[5px] bg-[#5E6AD2] hover:bg-[#6A76DE] text-[12px] font-medium text-white cursor-pointer"
                  >
                    Add milestone
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingMilestone(true)}
                className="h-7 px-2 -ml-2 rounded-[5px] text-[12px] text-muted hover:text-zinc-200 hover:bg-white/[0.04] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Milestone</span>
              </button>
            )}
          </section>
        </div>
      </div>

      {workspaceStore.projectDetailsOpen && (
        <ProjectDetailsSidebar
          project={project}
          onJumpToUpdateComposer={() => setComposingUpdate(true)}
        />
      )}
    </div>
  );
});
