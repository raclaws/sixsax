import { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  CornerDownRight,
  FileText,
  Flag,
  Gauge,
  GitBranch,
  GitMerge,
  Link2,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { PRIORITY_META } from '../data/seed';
import {
  formatDueDateLabel,
  formatShortDate,
  IssueModel,
  workspaceStore,
} from '../store/workspaceStore';
import { IssuePriority, SubIssueSortOrder } from '../types/issue';
import { KbdTokens, PriorityIcon, ProjectStatusIcon, StatusIcon } from './Icons';
import { RichTextBody } from './RichTextBody';
import { ProjectBadge } from './ui/ProjectIconPicker';
import { CompactSelect } from './ui/SharedPrimitives';

interface IssueDetailPaneProps {
  issue: IssueModel;
  positionIndex: number;
  totalInView: number;
}

export const IssueDetailPane = observer(function IssueDetailPane({
  issue,
  positionIndex,
  totalInView,
}: IssueDetailPaneProps) {
  const [titleDraft, setTitleDraft] = useState(issue.title);
  const [descDraft, setDescDraft] = useState(issue.description);
  const [editingDesc, setEditingDesc] = useState(false);
  const [newSubTitle, setNewSubTitle] = useState('');
  const [addingSub, setAddingSub] = useState(false);
  const [subIssuesOpen, setSubIssuesOpen] = useState(true);
  const [subDisplayMenuOpen, setSubDisplayMenuOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [copiedKey, setCopiedKey] = useState<'id' | 'branch' | 'url' | null>(null);
  const [projectHoverAnchor, setProjectHoverAnchor] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const subDisplayMenuRef = useRef<HTMLDivElement>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const descTextareaRef = useRef<HTMLTextAreaElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const issueRef = useRef(issue);
  issueRef.current = issue;
  const lastRenameSignalRef = useRef(workspaceStore.detailRenameSignal);
  const lastFocusDescSignalRef = useRef(workspaceStore.detailFocusDescriptionSignal);
  const lastAddSubSignalRef = useRef(workspaceStore.detailAddSubIssueSignal);

  useEffect(() => {
    setTitleDraft(issue.title);
    setDescDraft(issue.description);
    setEditingDesc(false);
    setCopiedKey(null);
  }, [issue.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const triggerCopied = (key: 'id' | 'branch' | 'url') => {
    setCopiedKey(key);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedKey(null);
      copyTimerRef.current = null;
    }, 1200);
  };

  useEffect(() => {
    setTitleDraft(issue.title);
    setDescDraft(issue.description);
  }, [issue.title, issue.description]);

  // Focus & select title input when 'R' is pressed inside detail view
  useEffect(() => {
    if (workspaceStore.detailRenameSignal !== lastRenameSignalRef.current) {
      lastRenameSignalRef.current = workspaceStore.detailRenameSignal;
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [workspaceStore.detailRenameSignal]);

  // Focus description editor when 'E' is pressed inside detail view
  useEffect(() => {
    if (
      workspaceStore.detailFocusDescriptionSignal !==
      lastFocusDescSignalRef.current
    ) {
      lastFocusDescSignalRef.current =
        workspaceStore.detailFocusDescriptionSignal;
      setEditingDesc(true);
    }
  }, [workspaceStore.detailFocusDescriptionSignal]);

  useEffect(() => {
    if (editingDesc && descTextareaRef.current) {
      const el = descTextareaRef.current;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  }, [editingDesc]);

  // Open inline sub-issue form when ⌘⇧O is pressed
  useEffect(() => {
    if (
      workspaceStore.detailAddSubIssueSignal !== lastAddSubSignalRef.current
    ) {
      lastAddSubSignalRef.current = workspaceStore.detailAddSubIssueSignal;
      setAddingSub(true);
    }
  }, [workspaceStore.detailAddSubIssueSignal]);

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== issueRef.current.title) {
      workspaceStore.patchIssues([issueRef.current.id], { title: trimmed }, 'Updated title');
    } else if (!trimmed) {
      setTitleDraft(issueRef.current.title);
    }
  };

  const commitDescription = () => {
    if (descDraft !== issueRef.current.description) {
      workspaceStore.patchIssues(
        [issueRef.current.id],
        { description: descDraft },
        'Updated description'
      );
    }
  };

  const createSubIssue = () => {
    const trimmed = newSubTitle.trim();
    if (trimmed) {
      const inheritedStatus =
        issue.statusCategory === 'completed' || issue.statusCategory === 'canceled'
          ? workspaceStore.defaultIssueStatusId
          : issue.status;
      workspaceStore.createIssue({
        title: trimmed,
        description: '',
        status: inheritedStatus,
        priority: issue.priority,
        projectId: issue.projectId,
        milestoneId: issue.milestoneId,
        parentId: issue.id,
        focused: issue.focused,
      });
      workspaceStore.openIssueDetail(issue.id);
    }
    setNewSubTitle('');
    setAddingSub(false);
  };

  const submitNote = () => {
    if (!noteDraft.trim()) return;
    workspaceStore.addNoteToIssue(issue.id, noteDraft);
    setNoteDraft('');
  };

  useEffect(() => {
    if (!subDisplayMenuOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (
        subDisplayMenuRef.current &&
        !subDisplayMenuRef.current.contains(e.target as Node)
      ) {
        setSubDisplayMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, [subDisplayMenuOpen]);

  const subIssues = issue.subIssues;
  const subProgress = issue.subIssueProgress;

  const subOrderPriorityRank: Record<IssuePriority, number> = {
    urgent: 0,
    high: 1,
    medium: 2,
    low: 3,
    none: 4,
  };

  const visibleSubIssues = [...subIssues]
    .filter((s) =>
      workspaceStore.hideCompletedSubIssues
        ? s.statusCategory !== 'completed' && s.statusCategory !== 'canceled'
        : true
    )
    .sort((a, b) => {
      switch (workspaceStore.subIssueOrder) {
        case 'status':
          return (
            workspaceStore.getStatusRank(a.status) -
              workspaceStore.getStatusRank(b.status) ||
            a.sortOrder - b.sortOrder
          );
        case 'priority':
          return (
            subOrderPriorityRank[a.priority] - subOrderPriorityRank[b.priority] ||
            a.sortOrder - b.sortOrder
          );
        case 'dueDate': {
          const da = a.dueDate ?? Number.MAX_SAFE_INTEGER;
          const db = b.dueDate ?? Number.MAX_SAFE_INTEGER;
          return da - db || a.sortOrder - b.sortOrder;
        }
        case 'manual':
        default:
          return a.sortOrder - b.sortOrder;
      }
    });

  const project = issue.project;
  const milestone = issue.milestone;
  const parent = issue.parent;
  const dueState = issue.dueState;
  const blockingIssues = issue.blockingIssues;
  const blockedByIssues = issue.blockedByIssues;
  const duplicateOf = issue.duplicateOfIssue;
  const labelsMap = workspaceStore.labelsById;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#131316]">
      {/* Detail Sub-Header */}
      <div className="h-11 px-5 border-b border-white/[0.06] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              commitTitle();
              commitDescription();
              workspaceStore.closeIssueDetail();
            }}
            className="h-7 px-2.5 -ml-2 rounded-[6px] inline-flex items-center gap-1.5 text-[12px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
            <KbdTokens tokens={['Esc']} className="ml-1" />
          </button>

          {parent && (
            <>
              <span className="text-muted">/</span>
              <button
                type="button"
                onClick={() => workspaceStore.openIssueDetail(parent.id)}
                className="font-mono text-[12px] text-muted hover:text-zinc-200 truncate max-w-[140px] cursor-pointer"
              >
                {parent.id}
              </button>
            </>
          )}

          <span className="text-muted">/</span>
          <span className="font-mono text-[12px] text-zinc-300 tabular-nums shrink-0">
            {issue.identifier}
          </span>

          <div className="flex items-center gap-0.5 ml-1">
            <button
              type="button"
              title="Copy issue ID (⌘.)"
              aria-label="Copy issue ID"
              onClick={() => {
                workspaceStore.copyIssueId(issue.id);
                triggerCopied('id');
              }}
              className={`w-6 h-6 rounded-[4px] flex items-center justify-center transition-colors cursor-pointer ${
                copiedKey === 'id'
                  ? 'text-emerald-400 bg-emerald-500/10'
                  : 'text-muted hover:text-zinc-200 hover:bg-white/[0.06]'
              }`}
            >
              {copiedKey === 'id' ? (
                <Check className="w-3 h-3 stroke-[2.5]" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
            </button>
            <button
              type="button"
              title="Copy git branch name (⌘⇧.)"
              aria-label="Copy git branch name"
              onClick={() => {
                workspaceStore.copyIssueBranch(issue.id);
                triggerCopied('branch');
              }}
              className={`w-6 h-6 rounded-[4px] flex items-center justify-center transition-colors cursor-pointer ${
                copiedKey === 'branch'
                  ? 'text-emerald-400 bg-emerald-500/10'
                  : 'text-muted hover:text-zinc-200 hover:bg-white/[0.06]'
              }`}
            >
              {copiedKey === 'branch' ? (
                <Check className="w-3 h-3 stroke-[2.5]" />
              ) : (
                <GitBranch className="w-3 h-3" />
              )}
            </button>
            <button
              type="button"
              title="Copy issue link (⌘⇧,)"
              aria-label="Copy issue link"
              onClick={() => {
                workspaceStore.copyIssueUrl(issue.id);
                triggerCopied('url');
              }}
              className={`w-6 h-6 rounded-[4px] flex items-center justify-center transition-colors cursor-pointer ${
                copiedKey === 'url'
                  ? 'text-emerald-400 bg-emerald-500/10'
                  : 'text-muted hover:text-zinc-200 hover:bg-white/[0.06]'
              }`}
            >
              {copiedKey === 'url' ? (
                <Check className="w-3 h-3 stroke-[2.5]" />
              ) : (
                <Link2 className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {issue.statusCategory === 'triage' && (
            <div className="flex items-center gap-1.5 mr-2">
              <button
                type="button"
                onClick={() => {
                  const acceptStatus = workspaceStore.defaultIssueStatusId;
                  const acceptDef = workspaceStore.getStatusDef(acceptStatus);
                  workspaceStore.patchIssues(
                    [issue.id],
                    { status: acceptStatus },
                    `Accepted to ${acceptDef.name}`
                  );
                  if (workspaceStore.activeView === 'triage') {
                    workspaceStore.closeIssueDetail();
                  }
                }}
                className="h-7 px-2.5 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] text-[12px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Accept</span>
                <span className="font-mono text-[10px] text-white/75">1</span>
              </button>
              <button
                type="button"
                onClick={() => workspaceStore.requestDeclineTriage([issue.id])}
                className="h-7 px-2.5 rounded-[6px] bg-white/[0.05] hover:bg-white/[0.09] text-[12px] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Decline</span>
                <span className="font-mono text-[10px] text-muted">D</span>
              </button>
              <button
                type="button"
                onClick={() => workspaceStore.openPicker('duplicate')}
                className="h-7 px-2.5 rounded-[6px] bg-white/[0.05] hover:bg-white/[0.09] text-[12px] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <GitMerge className="w-3.5 h-3.5 text-zinc-400" />
                <span>Duplicate</span>
              </button>
            </div>
          )}

          {positionIndex >= 0 && (
            <span className="text-[11px] font-mono text-muted tabular-nums mr-1">
              {positionIndex + 1} / {totalInView}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              commitTitle();
              commitDescription();
              workspaceStore.moveCursor(-1);
            }}
            title="Previous issue (K)"
            className="w-7 h-7 rounded-[6px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] border border-white/[0.07] cursor-pointer"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              commitTitle();
              commitDescription();
              workspaceStore.moveCursor(1);
            }}
            title="Next issue (J)"
            className="w-7 h-7 rounded-[6px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] border border-white/[0.07] cursor-pointer"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Editor + Properties Split */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto px-10 py-8">
          <div className="max-w-[680px] space-y-6">
            {duplicateOf && (
              <div className="px-3.5 py-2.5 rounded-[7px] bg-[#16161A] border border-white/[0.08] flex items-center justify-between gap-3 text-[12px]">
                <div className="flex items-center gap-2 min-w-0 text-zinc-300">
                  <GitMerge className="w-3.5 h-3.5 text-[#7C86E8] shrink-0" />
                  <span>Marked as duplicate of</span>
                  <button
                    type="button"
                    onClick={() => workspaceStore.openIssueDetail(duplicateOf.id)}
                    className="font-mono text-[#8A94F0] hover:underline truncate cursor-pointer"
                  >
                    {duplicateOf.id} · {duplicateOf.title}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => workspaceStore.clearDuplicate(issue.id)}
                  className="text-[11px] text-muted hover:text-zinc-200 shrink-0 cursor-pointer"
                >
                  Unlink
                </button>
              </div>
            )}

            <div className="space-y-4">
              <input
                ref={titleInputRef}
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
                aria-label="Issue title"
                className="w-full bg-transparent text-[22px] font-semibold text-zinc-100 leading-snug focus:outline-none"
              />
              {editingDesc ? (
                <div className="space-y-2">
                  <textarea
                    ref={descTextareaRef}
                    value={descDraft}
                    onChange={(e) => setDescDraft(e.target.value)}
                    onBlur={() => {
                      commitDescription();
                      setEditingDesc(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        commitDescription();
                        setEditingDesc(false);
                      } else if (
                        (e.metaKey || e.ctrlKey) &&
                        e.key === 'Enter'
                      ) {
                        e.preventDefault();
                        commitDescription();
                        setEditingDesc(false);
                      }
                    }}
                    aria-label="Issue description"
                    placeholder="Add description... Supports `code`, **bold**, *italic*, - [ ] checklists, and URLs"
                    rows={7}
                    className="w-full p-3 rounded-[7px] bg-[#16161A] border border-[#5E6AD2]/60 text-[14px] text-zinc-200 placeholder:text-muted leading-relaxed resize-y focus:outline-none"
                  />
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>Supports `code`, **bold**, *italic*, - [ ] checklists & URLs</span>
                    <span>⌘↵ or Esc to finish</span>
                  </div>
                </div>
              ) : (
                <div className="group/desc relative rounded-[7px] -mx-2 px-2 py-1.5 hover:bg-white/[0.02] transition-colors">
                  <button
                    type="button"
                    onClick={() => setEditingDesc(true)}
                    title="Edit description (E)"
                    className="absolute right-2 top-1.5 h-6 px-2 rounded-[5px] bg-[#1C1C21] border border-white/[0.08] text-[11px] text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1.5 opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                    <KbdTokens tokens={['E']} />
                  </button>
                  <RichTextBody
                    text={issue.description}
                    placeholder="Add description... (press E or click to write)"
                    onToggleChecklist={(lineIdx) =>
                      workspaceStore.toggleChecklistInDescription(
                        issue.id,
                        lineIdx
                      )
                    }
                    onActivateEdit={() => setEditingDesc(true)}
                  />
                </div>
              )}
            </div>

            {/* Sub-issues Section */}
            <div className="pt-5 border-t border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSubIssuesOpen((v) => !v)}
                  className="flex items-center gap-2 text-[12px] font-medium text-zinc-300 hover:text-zinc-100 cursor-pointer"
                >
                  {subIssuesOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-muted" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-muted" />
                  )}
                  <span>Sub-issues</span>
                  {subProgress.total > 0 && (() => {
                    const pct = Math.min(1, Math.max(0, subProgress.done / subProgress.total));
                    const r = 4.5;
                    const c = 2 * Math.PI * r;
                    return (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-400 tabular-nums">
                        <svg viewBox="0 0 12 12" className="w-3 h-3 -rotate-90" aria-hidden="true">
                          <circle
                            cx="6"
                            cy="6"
                            r={r}
                            fill="none"
                            stroke="rgba(255,255,255,0.16)"
                            strokeWidth="1.5"
                          />
                          {pct > 0 && (
                            <circle
                              cx="6"
                              cy="6"
                              r={r}
                              fill="none"
                              stroke="#5E6AD2"
                              strokeWidth="1.5"
                              strokeDasharray={c}
                              strokeDashoffset={c * (1 - pct)}
                              strokeLinecap="round"
                            />
                          )}
                        </svg>
                        <span>
                          {subProgress.done}/{subProgress.total}
                        </span>
                      </span>
                    );
                  })()}
                </button>

                <div className="flex items-center gap-1">
                  <div className="relative" ref={subDisplayMenuRef}>
                    <button
                      type="button"
                      aria-label="Sub-issue display options"
                      title="Sub-issue display options"
                      onClick={() => setSubDisplayMenuOpen((v) => !v)}
                      className={`w-6 h-6 rounded-[5px] flex items-center justify-center transition-colors cursor-pointer ${
                        subDisplayMenuOpen ||
                        workspaceStore.hideCompletedSubIssues ||
                        workspaceStore.subIssueOrder !== 'manual'
                          ? 'bg-white/[0.08] text-zinc-100'
                          : 'text-muted hover:text-zinc-200 hover:bg-white/[0.05]'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>

                    {subDisplayMenuOpen && (
                      <div
                        role="dialog"
                        aria-label="Sub-issue options"
                        className="absolute right-0 top-7 z-40 w-[236px] p-3 rounded-[8px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="text-zinc-400">Order by</span>
                          <CompactSelect
                            ariaLabel="Order sub-issues by"
                            value={workspaceStore.subIssueOrder}
                            onChange={(val) =>
                              workspaceStore.setSubIssueOrder(val as SubIssueSortOrder)
                            }
                            buttonClassName="text-[11px]"
                            options={[
                              { value: 'manual', label: 'Manual' },
                              { value: 'status', label: 'Status' },
                              { value: 'priority', label: 'Priority' },
                              { value: 'dueDate', label: 'Due date' },
                            ]}
                          />
                        </div>

                        <label className="flex items-center justify-between gap-2 text-[12px] cursor-pointer select-none">
                          <span className="text-zinc-300">
                            Always hide completed sub-issues
                          </span>
                          <input
                            type="checkbox"
                            checked={workspaceStore.hideCompletedSubIssues}
                            onChange={(e) =>
                              workspaceStore.setHideCompletedSubIssues(e.target.checked)
                            }
                            className="rounded border-white/20 bg-transparent accent-[#5E6AD2]"
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSubIssuesOpen(true);
                      setAddingSub(true);
                    }}
                    title="Add sub-issue (⌘⇧O)"
                    aria-label="Add sub-issue"
                    className="h-6 px-2 rounded-[5px] text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add sub-issue</span>
                    <KbdTokens tokens={['⌘', '⇧', 'O']} />
                  </button>
                </div>
              </div>

              {subIssuesOpen && visibleSubIssues.length > 0 && (
                <div className="divide-y divide-white/[0.05] border-t border-white/[0.05]">
                  {visibleSubIssues.map((sub) => {
                    const isCompletedOrCanceled =
                      sub.statusCategory === 'completed' ||
                      sub.statusCategory === 'canceled';
                    const subDueState = sub.dueState;
                    return (
                      <div
                        key={sub.id}
                        onClick={() => workspaceStore.openIssueDetail(sub.id)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          workspaceStore.openContextMenu({
                            kind: 'issue',
                            x: e.clientX,
                            y: e.clientY,
                            issueId: sub.id,
                          });
                        }}
                        className="h-9 px-2 flex items-center gap-2.5 hover:bg-white/[0.03] transition-colors cursor-pointer"
                      >
                        <PriorityIcon priority={sub.priority} className="w-3.5 h-3.5 shrink-0" />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const isDone = sub.statusCategory === 'completed';
                            const nextStatus = isDone
                              ? workspaceStore.defaultIssueStatusId
                              : workspaceStore.getCategoryDefaultStatusId('completed');
                            workspaceStore.patchIssues(
                              [sub.id],
                              { status: nextStatus },
                              isDone ? 'Reopened sub-issue' : 'Completed sub-issue'
                            );
                          }}
                          className="shrink-0 cursor-pointer"
                        >
                          <StatusIcon
                            status={sub.status}
                            category={sub.statusCategory}
                            color={sub.statusDef.color}
                            startedProgress={workspaceStore.getStartedProgress(sub.status)}
                            className="w-3.5 h-3.5"
                          />
                        </button>
                        <span className="font-mono text-[11px] text-muted tabular-nums shrink-0">
                          {sub.id}
                        </span>
                        <span
                          className={`flex-1 truncate text-[12px] ${
                            isCompletedOrCanceled ? 'text-zinc-400' : 'text-zinc-200'
                          }`}
                        >
                          {sub.title}
                        </span>

                        {sub.labels.length > 0 && (
                          <span className="hidden sm:inline-flex items-center gap-2 text-[11px] text-zinc-400 shrink-0">
                            {sub.labels.slice(0, 2).map((lblId) => {
                              const lbl = labelsMap.get(lblId);
                              if (!lbl) return null;
                              return (
                                <span
                                  key={lbl.id}
                                  className="inline-flex items-center gap-1"
                                >
                                  <span
                                    className="w-1.5 h-1.5 rounded-[2px]"
                                    style={{ backgroundColor: lbl.color }}
                                  />
                                  <span>{lbl.name}</span>
                                </span>
                              );
                            })}
                          </span>
                        )}

                        {sub.dueDate !== null && (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-mono tabular-nums shrink-0 ${
                              isCompletedOrCanceled
                                ? 'text-muted'
                                : subDueState === 'overdue'
                                  ? 'text-red-400'
                                  : subDueState === 'soon'
                                    ? 'text-amber-400'
                                    : 'text-muted'
                            }`}
                          >
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>{formatDueDateLabel(sub.dueDate)}</span>
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {subIssuesOpen &&
                subIssues.length > 0 &&
                visibleSubIssues.length === 0 &&
                workspaceStore.hideCompletedSubIssues && (
                  <div className="py-2 text-[12px] text-muted">
                    All {subProgress.total} sub-issues are completed.
                  </div>
                )}

              {addingSub && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    autoFocus
                    value={newSubTitle}
                    onChange={(e) => setNewSubTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        createSubIssue();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setAddingSub(false);
                        setNewSubTitle('');
                      }
                    }}
                    placeholder="Sub-issue title (Enter to save, Esc to cancel)..."
                    className="flex-1 h-8 px-3 rounded-[6px] bg-[#16161A] border border-[#5E6AD2]/60 text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={createSubIssue}
                    className="h-8 px-3 rounded-[6px] bg-[#5E6AD2] text-[12px] font-medium text-white cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>

            {/* Relations Section (Blocking, Blocked by, Duplicate) */}
            <div className="pt-5 border-t border-white/[0.06] space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-[12px] font-medium text-zinc-400">
                  Relations
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => workspaceStore.openPicker('relation')}
                    className="h-6 px-2 rounded-[5px] text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Link issue</span>
                  </button>
                  {!duplicateOf && (
                    <button
                      type="button"
                      onClick={() => workspaceStore.openPicker('duplicate')}
                      className="h-6 px-2 rounded-[5px] text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <GitMerge className="w-3 h-3" />
                      <span>Mark duplicate</span>
                    </button>
                  )}
                </div>
              </div>

              {(blockingIssues.length > 0 || blockedByIssues.length > 0) ? (
                <div className="border border-white/[0.06] rounded-[7px] divide-y divide-white/[0.05] bg-[#16161A]">
                  {blockedByIssues.map((rel) => (
                    <div
                      key={`by-${rel.id}`}
                      onClick={() => workspaceStore.openIssueDetail(rel.id)}
                      className="h-9 px-3 flex items-center gap-2.5 hover:bg-white/[0.04] cursor-pointer"
                    >
                      <span className="text-[11px] text-amber-400/90 w-[74px] shrink-0">
                        Blocked by
                      </span>
                      <StatusIcon
                        status={rel.status}
                        category={rel.statusCategory}
                        color={rel.statusDef.color}
                        startedProgress={workspaceStore.getStartedProgress(rel.status)}
                        className="w-3.5 h-3.5 shrink-0"
                      />
                      <span className="font-mono text-[11px] text-muted tabular-nums shrink-0">
                        {rel.id}
                      </span>
                      <span className="flex-1 truncate text-[12px] text-zinc-200">
                        {rel.title}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          workspaceStore.removeRelation(issue.id, rel.id, 'blockedBy');
                        }}
                        title="Remove relation"
                        className="p-1 rounded text-muted hover:text-zinc-200 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {blockingIssues.map((rel) => (
                    <div
                      key={`bl-${rel.id}`}
                      onClick={() => workspaceStore.openIssueDetail(rel.id)}
                      className="h-9 px-3 flex items-center gap-2.5 hover:bg-white/[0.04] cursor-pointer"
                    >
                      <span className="text-[11px] text-zinc-400 w-[74px] shrink-0">
                        Blocks
                      </span>
                      <StatusIcon
                        status={rel.status}
                        category={rel.statusCategory}
                        color={rel.statusDef.color}
                        startedProgress={workspaceStore.getStartedProgress(rel.status)}
                        className="w-3.5 h-3.5 shrink-0"
                      />
                      <span className="font-mono text-[11px] text-muted tabular-nums shrink-0">
                        {rel.id}
                      </span>
                      <span className="flex-1 truncate text-[12px] text-zinc-200">
                        {rel.title}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          workspaceStore.removeRelation(issue.id, rel.id, 'blocking');
                        }}
                        title="Remove relation"
                        className="p-1 rounded text-muted hover:text-zinc-200 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[12px] text-muted">
                  No blocking or blocked-by links
                </div>
              )}
            </div>

            {/* Personal Notes & Activity Timeline */}
            <div className="pt-5 border-t border-white/[0.06] space-y-3">
              <div className="text-[12px] font-medium text-zinc-400">
                Notes & Activity
              </div>

              {issue.notes.length > 0 && (
                <div className="space-y-2">
                  {issue.notes.map((entry) => (
                    <div
                      key={entry.id}
                      className={`text-[12px] leading-relaxed ${
                        entry.kind === 'activity'
                          ? 'text-muted flex items-center justify-between gap-3 py-0.5'
                          : 'p-3 rounded-[7px] bg-[#16161A] border border-white/[0.06] text-zinc-200 space-y-1'
                      }`}
                    >
                      {entry.kind === 'activity' ? (
                        <>
                          <span>{entry.body}</span>
                          <span className="font-mono text-[11px] text-muted tabular-nums shrink-0">
                            {new Date(entry.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </>
                      ) : (
                        <>
                          <RichTextBody
                            text={entry.body}
                            onToggleChecklist={(lineIdx) =>
                              workspaceStore.toggleChecklistInNote(
                                issue.id,
                                entry.id,
                                lineIdx
                              )
                            }
                            className="text-[12px]"
                          />
                          <div className="text-[11px] font-mono text-muted tabular-nums pt-0.5">
                            {new Date(entry.createdAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <textarea
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      submitNote();
                    }
                  }}
                  placeholder="Add a personal work note... (⌘↵ to save)"
                  rows={2}
                  className="w-full p-3 rounded-[7px] bg-[#16161A] border border-white/[0.07] focus:border-[#5E6AD2]/60 text-[13px] text-zinc-200 placeholder:text-muted resize-none focus:outline-none"
                />
                {noteDraft.trim() && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={submitNote}
                      className="h-7 px-3 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] text-[12px] font-medium text-white cursor-pointer"
                    >
                      Save note
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Properties Sidebar */}
        <aside className="w-[280px] shrink-0 border-l border-white/[0.05] bg-[#131316] p-5 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-5">
            <div className="text-[11px] font-medium text-muted">Properties</div>

            <div className="space-y-2">
              <div className="grid grid-cols-[76px_1fr] items-center gap-2 min-h-7">
                <span className="text-[12px] text-muted">Status</span>
                <button
                  type="button"
                  onClick={() => workspaceStore.openPicker('status')}
                  className="h-7 px-2 -mx-2 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center justify-between gap-2 text-[12px] text-zinc-200 cursor-pointer min-w-0"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <StatusIcon
                      status={issue.status}
                      category={issue.statusCategory}
                      color={issue.statusDef.color}
                      startedProgress={workspaceStore.getStartedProgress(issue.status)}
                      className="w-3.5 h-3.5 shrink-0"
                    />
                    <span className="truncate">{issue.statusDef.name}</span>
                  </span>
                  <KbdTokens tokens={['S']} />
                </button>
              </div>

              <div className="grid grid-cols-[76px_1fr] items-center gap-2 min-h-7">
                <span className="text-[12px] text-muted">Priority</span>
                <button
                  type="button"
                  onClick={() => workspaceStore.openPicker('priority')}
                  className="h-7 px-2 -mx-2 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center justify-between gap-2 text-[12px] text-zinc-200 cursor-pointer min-w-0"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <PriorityIcon priority={issue.priority} className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{PRIORITY_META[issue.priority].label}</span>
                  </span>
                  <KbdTokens tokens={['P']} />
                </button>
              </div>

              <div className="grid grid-cols-[76px_1fr] items-center gap-2 min-h-7">
                <span className="text-[12px] text-muted">Due date</span>
                <div className="group/prop flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={(e) =>
                      workspaceStore.openPicker(
                        'dueDate',
                        null,
                        e.currentTarget.getBoundingClientRect()
                      )
                    }
                    className={`flex-1 min-w-0 h-7 px-2 -ml-2 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center justify-between gap-1.5 text-[12px] cursor-pointer ${
                      dueState === 'overdue'
                        ? 'text-red-400'
                        : dueState === 'soon'
                          ? 'text-amber-400'
                          : 'text-zinc-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono tabular-nums truncate">
                        {issue.dueDate !== null
                          ? formatDueDateLabel(issue.dueDate)
                          : 'Set date'}
                      </span>
                    </span>
                    <KbdTokens tokens={['⇧', 'D']} />
                  </button>
                  {issue.dueDate !== null && (
                    <button
                      type="button"
                      title="Remove due date (⌘⇧D)"
                      onClick={() =>
                        workspaceStore.patchIssues(
                          [issue.id],
                          { dueDate: null },
                          'Removed due date'
                        )
                      }
                      className="p-1 rounded text-muted hover:text-zinc-200 hover:bg-white/[0.06] opacity-70 group-hover/prop:opacity-100 transition-opacity cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-[76px_1fr] items-center gap-2 min-h-7">
                <span className="text-[12px] text-muted">Estimate</span>
                <div className="group/prop flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={(e) =>
                      workspaceStore.openPicker(
                        'estimate',
                        null,
                        e.currentTarget.getBoundingClientRect()
                      )
                    }
                    className="flex-1 min-w-0 h-7 px-2 -ml-2 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center justify-between gap-2 text-[12px] text-zinc-200 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Gauge className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="font-mono tabular-nums truncate">
                        {issue.estimate !== null ? `${issue.estimate} pts` : 'None'}
                      </span>
                    </span>
                    <KbdTokens tokens={['⇧', 'E']} />
                  </button>
                  {issue.estimate !== null && (
                    <button
                      type="button"
                      title="Clear estimate"
                      onClick={() =>
                        workspaceStore.patchIssues(
                          [issue.id],
                          { estimate: null },
                          'Cleared estimate'
                        )
                      }
                      className="p-1 rounded text-muted hover:text-zinc-200 hover:bg-white/[0.06] opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-[76px_1fr] items-center gap-2 min-h-7">
                <span className="text-[12px] text-muted">Parent</span>
                <div className="group/prop flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => workspaceStore.openPicker('parent')}
                    className="flex-1 min-w-0 h-7 px-2 -ml-2 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center justify-between gap-2 text-[12px] text-zinc-200 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <CornerDownRight className="w-3.5 h-3.5 text-muted shrink-0" />
                      <span
                        className={`truncate ${
                          parent ? 'font-mono text-zinc-200' : 'text-muted'
                        }`}
                      >
                        {parent ? parent.id : 'Set parent'}
                      </span>
                    </span>
                    <KbdTokens tokens={['⌘', '⇧', 'U']} />
                  </button>
                  {parent && (
                    <>
                      <button
                        type="button"
                        title={`Open parent ${parent.id}`}
                        aria-label={`Open parent ${parent.id}`}
                        onClick={() => workspaceStore.openIssueDetail(parent.id)}
                        className="w-6 h-6 rounded-full border border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.09] text-zinc-300 hover:text-zinc-100 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Remove parent issue"
                        onClick={() =>
                          workspaceStore.setParentIssue([issue.id], null)
                        }
                        className="p-1 rounded text-muted hover:text-zinc-200 hover:bg-white/[0.06] opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Labels Section (pills + '+') */}
            <div className="pt-4 border-t border-white/[0.06] space-y-2">
              <div className="text-[11px] font-medium text-muted">Labels</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {issue.labels.map((lblId) => {
                  const lbl = labelsMap.get(lblId);
                  if (!lbl) return null;
                  return (
                    <button
                      key={lbl.id}
                      type="button"
                      title="Edit labels (L)"
                      onClick={(e) =>
                        workspaceStore.openPicker(
                          'labels',
                          null,
                          e.currentTarget.getBoundingClientRect()
                        )
                      }
                      className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border border-white/[0.09] bg-white/[0.025] hover:bg-white/[0.07] text-[12px] text-zinc-200 cursor-pointer"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: lbl.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate max-w-[140px]">{lbl.name}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  title="Edit labels (L)"
                  aria-label="Edit labels"
                  onClick={(e) =>
                    workspaceStore.openPicker(
                      'labels',
                      null,
                      e.currentTarget.getBoundingClientRect()
                    )
                  }
                  className="h-6 w-6 rounded-full hover:bg-white/[0.07] text-muted hover:text-zinc-100 inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Domain Section (visible when > 1 domain) */}
            {workspaceStore.domains.length > 1 && (
              <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
                <div className="text-[11px] font-medium text-muted">Domain</div>
                <button
                  type="button"
                  title="Move issue to another domain"
                  onClick={(e) =>
                    workspaceStore.openPicker(
                      'domain',
                      null,
                      e.currentTarget.getBoundingClientRect()
                    )
                  }
                  className="min-w-0 h-7 px-2.5 rounded-full border border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.08] inline-flex items-center gap-2 text-[12px] text-zinc-200 cursor-pointer max-w-[196px]"
                >
                  <ProjectBadge
                    color={issue.domain.color}
                    icon={issue.domain.icon}
                    fallbackKey={issue.domain.id}
                    variant="bare"
                    size="xs"
                  />
                  <span className="truncate text-zinc-100">{issue.domain.name}</span>
                  <span className="text-[10px] font-mono text-muted shrink-0">
                    {issue.domain.key}
                  </span>
                </button>
              </div>
            )}

            {/* Project Section (change picker pill + circular > jump to project with hover preview) */}
            <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
              <div className="text-[11px] font-medium text-muted">Project</div>
              <div className="group/prop flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  title="Change project (⇧P)"
                  onClick={(e) =>
                    workspaceStore.openPicker(
                      'project',
                      null,
                      e.currentTarget.getBoundingClientRect()
                    )
                  }
                  className="min-w-0 h-7 px-2.5 rounded-full border border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.08] inline-flex items-center gap-2 text-[12px] text-zinc-200 cursor-pointer max-w-[196px]"
                >
                  {project && (
                    <ProjectBadge
                      color={project.color}
                      icon={project.icon}
                      fallbackKey={project.id}
                      variant="bare"
                      size="xs"
                    />
                  )}
                  <span className={`truncate ${project ? 'text-zinc-100' : 'text-muted'}`}>
                    {project ? project.name : 'Add to project'}
                  </span>
                </button>

                {project && (
                  <>
                    <button
                      type="button"
                      title={`Open project: ${project.name}`}
                      aria-label={`Open project ${project.name}`}
                      onClick={() => {
                        setProjectHoverAnchor(null);
                        workspaceStore.setView('project', project.id);
                      }}
                      onMouseEnter={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        setProjectHoverAnchor({
                          left: Math.max(12, r.left - 276),
                          top: Math.max(12, Math.min(window.innerHeight - 170, r.top - 12)),
                        });
                      }}
                      onMouseLeave={() => setProjectHoverAnchor(null)}
                      onBlur={() => setProjectHoverAnchor(null)}
                      className="w-7 h-7 rounded-full border border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.09] text-zinc-300 hover:text-zinc-100 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Remove from project"
                      aria-label="Remove from project"
                      onClick={() => {
                        setProjectHoverAnchor(null);
                        workspaceStore.patchIssues(
                          [issue.id],
                          { projectId: null },
                          'Cleared project'
                        );
                      }}
                      className="p-1 rounded text-muted hover:text-zinc-200 hover:bg-white/[0.06] opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>

              {project && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    title="Change milestone (⇧M)"
                    onClick={(e) =>
                      workspaceStore.openPicker(
                        'milestone',
                        null,
                        e.currentTarget.getBoundingClientRect()
                      )
                    }
                    className="flex-1 min-w-0 h-7 px-2 -ml-2 rounded-[5px] hover:bg-white/[0.06] inline-flex items-center justify-between gap-2 text-[12px] text-zinc-200 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Flag className="w-3.5 h-3.5 text-[#7C86E8] shrink-0" />
                      <span className={`truncate ${milestone ? 'text-zinc-200' : 'text-muted'}`}>
                        {milestone ? milestone.title : 'Set milestone'}
                      </span>
                    </span>
                    <KbdTokens tokens={['⇧', 'M']} />
                  </button>
                  {milestone && (
                    <>
                      <button
                        type="button"
                        title={`Open milestone: ${milestone.title}`}
                        aria-label={`Open milestone ${milestone.title}`}
                        onClick={() =>
                          workspaceStore.filterIssuesByMilestone(
                            project.id,
                            milestone.id
                          )
                        }
                        className="w-6 h-6 rounded-full border border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.09] text-zinc-300 hover:text-zinc-100 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Clear milestone"
                        aria-label="Clear milestone"
                        onClick={() =>
                          workspaceStore.patchIssues(
                            [issue.id],
                            { milestoneId: null },
                            'Cleared milestone'
                          )
                        }
                        className="p-1 rounded text-muted hover:text-zinc-200 hover:bg-white/[0.06] opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-white/[0.06] space-y-2.5 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="text-muted">Created</span>
                <span className="font-mono text-zinc-400 tabular-nums">
                  {new Date(issue.createdAt).toLocaleDateString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Updated</span>
                <span className="font-mono text-zinc-400 tabular-nums">
                  {new Date(issue.updatedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.06] space-y-1">
            <button
              type="button"
              onClick={() => workspaceStore.saveIssueAsTemplate(issue.id)}
              className="w-full h-8 px-2.5 rounded-[6px] flex items-center gap-2 text-[12px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Save as template</span>
            </button>
            <button
              type="button"
              onClick={() => workspaceStore.deleteIssues([issue.id])}
              className="w-full h-8 px-2.5 rounded-[6px] flex items-center justify-between text-[12px] text-zinc-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete issue</span>
              </span>
              <KbdTokens tokens={['⌘', '⌫']} />
            </button>
          </div>
        </aside>
      </div>

      {project && projectHoverAnchor && (() => {
        const pStatusDef = workspaceStore.getProjectStatusDef(project.status);
        const pStats = workspaceStore.getProjectStats(project.id);
        const ringR = 5;
        const ringC = 2 * Math.PI * ringR;
        const ringOffset = ringC * (1 - pStats.progressPct / 100);
        return (
          <div
            role="tooltip"
            style={{ left: projectHoverAnchor.left, top: projectHoverAnchor.top }}
            className="fixed z-50 w-[264px] pointer-events-none rounded-[10px] bg-[#1C1D22] border border-white/[0.12] cadence-overlay p-3.5 space-y-2.5 text-[12px]"
          >
            <div className="space-y-1">
              <div className="text-[11px] font-mono text-muted truncate">
                {project.id}
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <ProjectBadge
                  color={project.color}
                  icon={project.icon}
                  fallbackKey={project.id}
                  variant="bare"
                  size="sm"
                />
                <span className="font-semibold text-zinc-100 truncate">
                  {project.name}
                </span>
              </div>
            </div>

            <div className="border-t border-white/[0.08] pt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px] text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <ProjectStatusIcon
                  status={project.status}
                  category={pStatusDef.category}
                  color={pStatusDef.color}
                  progress={pStats.progressPct / 100}
                  className="w-3.5 h-3.5 shrink-0"
                />
                <span>{pStatusDef.name}</span>
              </span>

              <span className="inline-flex items-center gap-1.5">
                <PriorityIcon priority={project.priority} className="w-3 h-3 shrink-0" />
                <span>{PRIORITY_META[project.priority].label}</span>
              </span>

              {project.targetDate !== null && (
                <span className="inline-flex items-center gap-1.5 text-zinc-300">
                  <Calendar className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="font-mono tabular-nums">
                    {formatShortDate(project.targetDate)}
                  </span>
                </span>
              )}

              <span className="inline-flex items-center gap-1.5">
                <svg viewBox="0 0 14 14" className="w-3.5 h-3.5 shrink-0 -rotate-90" aria-hidden="true">
                  <circle
                    cx="7"
                    cy="7"
                    r={ringR}
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1.75"
                  />
                  <circle
                    cx="7"
                    cy="7"
                    r={ringR}
                    fill="none"
                    stroke="#7C86E8"
                    strokeWidth="1.75"
                    strokeDasharray={ringC}
                    strokeDashoffset={ringOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="tabular-nums">
                  <span className="font-semibold text-zinc-100">{pStats.progressPct}%</span>{' '}
                  <span className="text-muted">of {pStats.total}</span>
                </span>
              </span>
            </div>
          </div>
        );
      })()}
    </div>
  );
});
