import { useCallback, useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { Calendar, CornerDownRight, GitBranch, Plus } from 'lucide-react';
import { formatDueDateLabel, IssueModel, workspaceStore } from '../store/workspaceStore';
import { IssueStatus, WorkflowStateDef } from '../types/issue';
import { PriorityIcon, StatusIcon } from './Icons';
import { ProjectBadge } from './ui/ProjectIconPicker';

const POINTER_DEADZONE_PX = 4;

const BoardCard = observer(function BoardCard({
  issue,
  dropPosition,
  onDragStart,
  onCardDragOver,
  onCardDrop,
  onDragEnd,
  onCardPointerMove,
}: {
  issue: IssueModel;
  dropPosition: 'before' | 'after' | null;
  onDragStart: (e: React.DragEvent, id: string) => void;
  onCardDragOver: (e: React.DragEvent, issue: IssueModel, pos: 'before' | 'after') => void;
  onCardDrop: (e: React.DragEvent, issue: IssueModel, pos: 'before' | 'after') => void;
  onDragEnd: () => void;
  onCardPointerMove: (e: React.PointerEvent, issueId: string) => void;
}) {
  const isFocused = workspaceStore.activeIssueId === issue.id;
  const isSelected = workspaceStore.selectedIds.has(issue.id);
  const isEditing = workspaceStore.editingIssueId === issue.id;
  const visibleProps = workspaceStore.visiblePropertiesSet;
  const project = issue.project;
  const sub = issue.subIssueProgress;
  const dueState = issue.dueState;
  const labelsMap = workspaceStore.labelsById;

  const renameInputRef = useRef<HTMLInputElement>(null);
  const cancelGuardRef = useRef(false);

  useEffect(() => {
    if (isEditing && renameInputRef.current) {
      cancelGuardRef.current = false;
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [isEditing]);

  const showMetadataRow =
    (visibleProps.has('project') && Boolean(project)) ||
    (visibleProps.has('labels') && issue.labels.length > 0) ||
    (visibleProps.has('subIssues') && sub.total > 0) ||
    (visibleProps.has('dueDate') && issue.dueDate !== null) ||
    (visibleProps.has('estimate') && issue.estimate !== null);

  return (
    <div
      draggable={!isEditing}
      onDragStart={(e) => {
        if (isEditing) return;
        onDragStart(e, issue.id);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        const pos = e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
        onCardDragOver(e, issue, pos);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        const pos = e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
        onCardDrop(e, issue, pos);
      }}
      onDragEnd={onDragEnd}
      onPointerMove={(e) => onCardPointerMove(e, issue.id)}
      onPointerDown={(e) => {
        if (e.button === 0 && !isEditing) {
          workspaceStore.focusIssue(issue.id);
        }
      }}
      onContextMenu={(e) => {
        if (isEditing) return;
        e.preventDefault();
        e.stopPropagation();
        workspaceStore.openContextMenu({
          kind: 'issue',
          x: e.clientX,
          y: e.clientY,
          issueId: issue.id,
        });
      }}
      onClick={(e) => {
        if (isEditing) return;
        if (e.shiftKey) {
          e.preventDefault();
          window.getSelection()?.removeAllRanges();
          workspaceStore.selectRangeTo(issue.id);
          return;
        }
        workspaceStore.openIssueDetail(issue.id);
      }}
      className={`cadence-card relative group p-3 rounded-[7px] border cursor-pointer select-none transition-colors space-y-2 ${
        isSelected
          ? 'bg-[#5E6AD2]/[0.14] border-[#5E6AD2]/65'
          : isFocused
            ? 'bg-[#171A24] border-[#5E6AD2]/45 shadow-[0_0_0_1px_rgba(94,106,210,0.2)]'
            : 'bg-[#13161E] border-white/[0.06] hover:border-white/[0.12]'
      }`}
    >
      {dropPosition === 'before' && (
        <div className="pointer-events-none absolute -top-1.5 left-1 right-1 h-[2px] bg-[#5E6AD2] z-10 rounded-full shadow-[0_0_8px_rgba(94,106,210,0.65)]" />
      )}
      {dropPosition === 'after' && (
        <div className="pointer-events-none absolute -bottom-1.5 left-1 right-1 h-[2px] bg-[#5E6AD2] z-10 rounded-full shadow-[0_0_8px_rgba(94,106,210,0.65)]" />
      )}

      {(visibleProps.has('id') || visibleProps.has('priority')) && (
        <div className="flex items-center justify-between gap-2 min-h-[16px]">
          {visibleProps.has('id') ? (
            <span className="text-[11px] font-mono text-muted tabular-nums leading-none">
              {issue.identifier}
            </span>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-1.5">
            {visibleProps.has('priority') && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  workspaceStore.focusIssue(issue.id);
                  workspaceStore.openPicker('priority', issue.id);
                }}
                className="p-0.5 rounded hover:bg-white/[0.08] cursor-pointer"
              >
                <PriorityIcon priority={issue.priority} className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {issue.parent && (
        <div className="flex items-center gap-1 text-[11px] font-mono text-muted leading-none">
          <CornerDownRight className="w-3 h-3 text-muted shrink-0" />
          <span className="truncate">{issue.parent.id}</span>
        </div>
      )}

      {isEditing ? (
        <input
          ref={renameInputRef}
          type="text"
          value={workspaceStore.editingTitleDraft}
          onChange={(e) => workspaceStore.setEditingTitleDraft(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              workspaceStore.commitInlineRename();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              cancelGuardRef.current = true;
              workspaceStore.cancelInlineRename();
            }
          }}
          onBlur={() => {
            if (cancelGuardRef.current) {
              cancelGuardRef.current = false;
              return;
            }
            workspaceStore.commitInlineRename();
          }}
          aria-label={`Rename ${issue.id}`}
          className="w-full h-7 px-2 rounded-[4px] bg-[#0B0C0F] border border-[#5E6AD2]/80 text-[13px] font-medium text-zinc-100 focus:outline-none"
        />
      ) : (
        <p className="text-[13px] font-medium text-zinc-100 leading-snug line-clamp-2">
          {issue.title}
        </p>
      )}

      {showMetadataRow && (
        <div className="pt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted leading-none min-h-[16px]">
          {visibleProps.has('project') && project && (
            <button
              type="button"
              title={`Open project: ${project.name}`}
              aria-label={`Open project ${project.name}`}
              onClick={(e) => {
                e.stopPropagation();
                workspaceStore.setView('project', project.id);
              }}
              className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 truncate max-w-[130px] cursor-pointer"
            >
              <ProjectBadge
                color={project.color}
                icon={project.icon}
                fallbackKey={project.id}
                variant="bare"
                size="xs"
              />
              <span className="truncate">{project.name}</span>
            </button>
          )}
          {visibleProps.has('labels') &&
            issue.labels.slice(0, 2).map((lblId) => {
              const lbl = labelsMap.get(lblId);
              if (!lbl) return null;
              return (
                <span key={lbl.id} className="inline-flex items-center gap-1">
                  <span
                    className="w-1.5 h-1.5 rounded-[2px]"
                    style={{ backgroundColor: lbl.color }}
                  />
                  <span>{lbl.name}</span>
                </span>
              );
            })}
          {visibleProps.has('dueDate') && issue.dueDate !== null && (
            <span
              className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                dueState === 'overdue'
                  ? 'text-red-400'
                  : dueState === 'soon'
                    ? 'text-amber-400'
                    : 'text-muted'
              }`}
            >
              <Calendar className="w-3 h-3" />
              {formatDueDateLabel(issue.dueDate)}
            </span>
          )}
          {visibleProps.has('estimate') && issue.estimate !== null && (
            <span className="font-mono tabular-nums text-muted">
              {issue.estimate}pt
            </span>
          )}
          {visibleProps.has('subIssues') && sub.total > 0 && (
            <span className="inline-flex items-center gap-1 font-mono tabular-nums ml-auto">
              <GitBranch className="w-3 h-3" />
              {sub.done}/{sub.total}
            </span>
          )}
        </div>
      )}
    </div>
  );
});

export const BoardView = observer(function BoardView() {
  const [draggedIds, setDraggedIds] = useState<string[] | null>(null);
  const [dropColumn, setDropColumn] = useState<IssueStatus | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    issueId: string;
    position: 'before' | 'after';
  } | null>(null);
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null);

  const inputMode = workspaceStore.inputMode;

  useEffect(() => {
    if (inputMode === 'keyboard') {
      lastPointerPosRef.current = null;
    }
  }, [inputMode]);

  const handleCardPointerMove = useCallback(
    (e: React.PointerEvent, issueId: string) => {
      if (workspaceStore.hasOverlayOpen || workspaceStore.editingIssueId !== null) {
        return;
      }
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
        if (workspaceStore.activeIssueId !== issueId) {
          workspaceStore.focusIssue(issueId);
        }
      }
    },
    []
  );

  const issues = workspaceStore.filteredIssues;
  const orderedStates: WorkflowStateDef[] = [...workspaceStore.boardOrderedWorkflowStates];
  const byStatus = new Map<IssueStatus, IssueModel[]>();
  const knownIds = new Set(orderedStates.map((s) => s.id));
  for (const s of orderedStates) byStatus.set(s.id, []);
  for (const issue of issues) {
    if (!knownIds.has(issue.status)) {
      knownIds.add(issue.status);
      orderedStates.push(workspaceStore.getStatusDef(issue.status));
      byStatus.set(issue.status, []);
    }
    byStatus.get(issue.status)!.push(issue);
  }

  const showEmptyGroups = workspaceStore.showEmptyGroups;
  const visibleColumns = orderedStates.filter((def) => {
    const count = byStatus.get(def.id)?.length ?? 0;
    if (workspaceStore.activeView === 'triage') {
      return def.category === 'triage';
    }
    if (workspaceStore.activeView === 'backlog') {
      return def.category === 'backlog';
    }
    if (workspaceStore.activeView === 'active') {
      const allowed =
        def.category === 'unstarted' ||
        def.category === 'started' ||
        def.category === 'completed';
      if (!allowed) return false;
      return count > 0 || showEmptyGroups || draggedIds !== null;
    }
    if (count > 0) return true;
    if (def.category === 'canceled') return false;
    return showEmptyGroups || draggedIds !== null;
  });

  const clearDrag = () => {
    setDraggedIds(null);
    setDropColumn(null);
    setDropTarget(null);
  };

  const resolveDraggedIds = (e: React.DragEvent): string[] => {
    if (draggedIds && draggedIds.length > 0) return draggedIds;
    const raw = e.dataTransfer.getData('text/plain');
    return raw ? raw.split(',').filter(Boolean) : [];
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    const ids =
      workspaceStore.selectedIds.size > 1 && workspaceStore.selectedIds.has(id)
        ? Array.from(workspaceStore.selectedIds)
        : [id];
    setDraggedIds(ids);
    e.dataTransfer.setData('text/plain', ids.join(','));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleCardDragOver = (
    _e: React.DragEvent,
    targetIssue: IssueModel,
    pos: 'before' | 'after'
  ) => {
    if (dropColumn !== targetIssue.status) setDropColumn(targetIssue.status);
    setDropTarget((prev) =>
      prev?.issueId === targetIssue.id && prev.position === pos
        ? prev
        : { issueId: targetIssue.id, position: pos }
    );
  };

  const handleCardDrop = (
    e: React.DragEvent,
    targetIssue: IssueModel,
    pos: 'before' | 'after'
  ) => {
    const ids = resolveDraggedIds(e);
    clearDrag();
    if (ids.length === 0 || ids.includes(targetIssue.id)) return;
    workspaceStore.reorderIssues(ids, targetIssue.id, pos, targetIssue.status);
  };

  const handleColumnDrop = (e: React.DragEvent, targetStatus: IssueStatus) => {
    e.preventDefault();
    const ids = resolveDraggedIds(e);
    clearDrag();
    if (ids.length === 0) return;
    workspaceStore.reorderIssues(ids, null, 'end', targetStatus);
  };

  const hiddenCount = workspaceStore.hiddenByDisplayCount;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-transparent">
      <div
        data-input-mode={inputMode}
        onPointerDown={() => workspaceStore.setInputMode('pointer')}
        className="flex-1 overflow-x-auto overflow-y-hidden p-4 flex gap-3.5"
      >
        {visibleColumns.map((def) => {
          const status = def.id;
          const list = byStatus.get(status) ?? [];
          const isOver = dropColumn === status;

          return (
            <section
              key={status}
              onDragOver={(e) => {
                e.preventDefault();
                if (dropColumn !== status) setDropColumn(status);
                if (dropTarget) setDropTarget(null);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  if (dropColumn === status) setDropColumn(null);
                }
              }}
              onDrop={(e) => handleColumnDrop(e, status)}
              className={`w-[290px] shrink-0 h-full flex flex-col rounded-[8px] border transition-colors ${
                isOver
                  ? 'bg-[#1B1D26] border-[#5E6AD2]/50'
                  : 'bg-[#16161A]/80 border-white/[0.06]'
              }`}
            >
              <header className="h-10 px-3 flex items-center justify-between border-b border-white/[0.05] shrink-0">
                <div className="flex items-center gap-2 text-[12px] font-medium text-zinc-200 min-w-0">
                  <StatusIcon
                    status={status}
                    category={def.category}
                    color={def.color}
                    startedProgress={workspaceStore.getStartedProgress(status)}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                  <span className="truncate">{def.name}</span>
                  <span className="font-mono text-[11px] text-muted tabular-nums shrink-0">
                    {list.length}
                  </span>
                </div>
                <button
                  type="button"
                  title={`New ${def.name} issue`}
                  onClick={() => workspaceStore.setQuickCreateOpen(true, status)}
                  className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </header>

              <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {list.slice(0, 80).map((issue) => (
                  <BoardCard
                    key={issue.id}
                    issue={issue}
                    dropPosition={
                      dropTarget?.issueId === issue.id ? dropTarget.position : null
                    }
                    onDragStart={handleDragStart}
                    onCardDragOver={handleCardDragOver}
                    onCardDrop={handleCardDrop}
                    onDragEnd={clearDrag}
                    onCardPointerMove={handleCardPointerMove}
                  />
                ))}
                {list.length > 80 && (
                  <div className="py-2 text-center text-[11px] text-muted font-mono tabular-nums">
                    +{list.length - 80} more (filter F or switch to List view ⌘B)
                  </div>
                )}
                {list.length === 0 && (
                  <div
                    className={`py-8 rounded-[6px] border border-dashed text-center text-[12px] transition-colors ${
                      isOver
                        ? 'border-[#5E6AD2]/55 bg-[#5E6AD2]/[0.08] text-[#B4BCF9]'
                        : 'border-white/[0.06] text-muted'
                    }`}
                  >
                    Drop issue here
                  </div>
                )}
                {list.length > 0 && isOver && !dropTarget && (
                  <div className="h-12 rounded-[6px] border border-dashed border-[#5E6AD2]/50 bg-[#5E6AD2]/[0.07] flex items-center justify-center text-[11px] text-[#B4BCF9]">
                    Move to {def.name}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {hiddenCount > 0 && (
        <div className="h-9 px-5 shrink-0 flex items-center justify-center gap-2 border-t border-white/[0.05] bg-[#0E0E10]/60 text-[12px] text-muted">
          <span className="tabular-nums">
            <strong className="font-medium text-zinc-300">{hiddenCount}</strong>{' '}
            {hiddenCount === 1 ? 'issue' : 'issues'} hidden by display options
          </span>
          <button
            type="button"
            onClick={() => workspaceStore.setDisplayOptionsOpen(true)}
            className="text-zinc-300 hover:text-zinc-100 underline underline-offset-2 decoration-white/25 hover:decoration-white/60 transition-colors cursor-pointer"
          >
            Show options
          </button>
        </div>
      )}
    </div>
  );
});
