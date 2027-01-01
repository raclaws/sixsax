import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  GitMerge,
  GripVertical,
  Pencil,
  Plus,
} from 'lucide-react';
import {
  PRIORITY_META,
  STATUS_CATEGORY_META,
  STATUS_DISPLAY_CATEGORY_ORDER,
} from '../data/seed';
import {
  buildHierarchicalBucket,
  formatDueDateLabel,
  formatShortDate,
  IssueModel,
  workspaceStore,
} from '../store/workspaceStore';
import { IssuePriority, IssueStatus, StatusCategory } from '../types/issue';
import { PriorityIcon, StatusIcon } from './Icons';
import { ProjectBadge } from './ui/ProjectIconPicker';

const HEADER_HEIGHT = 42;
const OVERSCAN_PX = 240;
const POINTER_DEADZONE_PX = 4;

type FlatRow =
  | {
      type: 'header';
      key: string;
      label: string;
      count: number;
      status?: IssueStatus;
      statusCategory?: StatusCategory;
      statusColor?: string;
      priority?: IssuePriority;
      projectId?: string;
      domainId?: string;
      domainIcon?: string | null;
      labelId?: string;
      projectColor?: string;
      collapsed: boolean;
    }
  | {
      type: 'issue';
      key: string;
      issue: IssueModel;
      depth: 0 | 1 | 2;
      promotedParentId: string | null;
      hasVisibleChildren: boolean;
      isCollapsed: boolean;
    };


function EmptyStateArt({
  kind,
}: {
  kind: 'triage' | 'focus' | 'filtered' | 'backlog' | 'default';
}) {
  if (kind === 'triage') {
    return (
      <svg
        viewBox="0 0 64 64"
        className="w-12 h-12 mx-auto text-muted"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="10"
          y="16"
          width="44"
          height="32"
          rx="6"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path
          d="M10 36h13l3.5 5h11L41 36h13"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="m25 27 5 5 9-9"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'focus') {
    return (
      <svg
        viewBox="0 0 64 64"
        className="w-12 h-12 mx-auto text-muted"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="32" cy="32" r="20" stroke="currentColor" strokeWidth="1.4" />
        <circle
          cx="32"
          cy="32"
          r="11"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeDasharray="3 3"
        />
        <circle cx="32" cy="32" r="2.75" fill="currentColor" />
      </svg>
    );
  }
  if (kind === 'filtered') {
    return (
      <svg
        viewBox="0 0 64 64"
        className="w-12 h-12 mx-auto text-muted"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M12 18h40M18 30h28M25 42h14"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="44" cy="42" r="7" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 64 64"
      className="w-12 h-12 mx-auto text-muted"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="14"
        y="14"
        width="36"
        height="36"
        rx="7"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M23 26h18M23 33h12M23 40h15"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

const IssueRow = observer(function IssueRow({
  issue,
  depth,
  promotedParentId,
  hasVisibleChildren,
  isCollapsed,
  top,
  rowHeight,
  canReorder,
  dropPosition,
  onRowPointerMove,
  onDragStartRow,
  onDragOverRow,
  onDropRow,
  onDragEndRow,
}: {
  issue: IssueModel;
  depth: 0 | 1 | 2;
  promotedParentId: string | null;
  hasVisibleChildren: boolean;
  isCollapsed: boolean;
  top: number;
  rowHeight: number;
  canReorder: boolean;
  dropPosition: 'before' | 'after' | null;
  onRowPointerMove: (e: React.PointerEvent, issueId: string) => void;
  onDragStartRow: (ids: string[]) => void;
  onDragOverRow: (targetId: string, pos: 'before' | 'after') => void;
  onDropRow: (e: React.DragEvent, targetId: string, pos: 'before' | 'after') => void;
  onDragEndRow: () => void;
}) {
  const isFocused = workspaceStore.activeIssueId === issue.id;
  const isSelected = workspaceStore.selectedIds.has(issue.id);
  const isEditing = workspaceStore.editingIssueId === issue.id;
  const visibleProps = workspaceStore.visiblePropertiesSet;
  const project = issue.project;
  const subProgress = issue.subIssueProgress;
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

  const indentPx = depth * 24;

  return (
    <div
      role="option"
      aria-selected={isSelected || isFocused}
      draggable={canReorder && !isEditing}
      onDragStart={(e) => {
        if (!canReorder || isEditing) return;
        const ids =
          workspaceStore.selectedIds.size > 1 &&
          workspaceStore.selectedIds.has(issue.id)
            ? Array.from(workspaceStore.selectedIds)
            : [issue.id];
        e.dataTransfer.setData('text/plain', ids.join(','));
        e.dataTransfer.effectAllowed = 'move';
        onDragStartRow(ids);
      }}
      onDragOver={(e) => {
        if (!canReorder) return;
        e.preventDefault();
        const rect = e.currentTarget.getBoundingClientRect();
        const pos = e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
        onDragOverRow(issue.id, pos);
      }}
      onDrop={(e) => {
        if (!canReorder) return;
        e.preventDefault();
        const rect = e.currentTarget.getBoundingClientRect();
        const pos = e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
        onDropRow(e, issue.id, pos);
      }}
      onDragEnd={onDragEndRow}
      style={{
        position: 'absolute',
        top,
        left: 0,
        right: 0,
        height: rowHeight,
        paddingLeft: 20 + indentPx,
      }}
      onPointerMove={(e) => onRowPointerMove(e, issue.id)}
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
      className={`cadence-row group pr-5 flex items-center gap-3 cursor-pointer select-none transition-colors duration-75 ${
        isSelected
          ? 'bg-[#5E6AD2]/[0.12]'
          : isFocused
            ? 'bg-white/[0.05]'
            : ''
      }`}
    >
      {/* Active Row Focus Rail */}
      {(isFocused || isSelected) && (
        <span
          className="pointer-events-none absolute left-0 top-1 bottom-1 w-[2px] rounded-r-[2px] bg-[#5E6AD2]"
          aria-hidden="true"
        />
      )}

      {/* Sub-issue L-elbow Nesting Guides */}
      {depth >= 1 && (
        <span
          className="pointer-events-none absolute top-0 h-1/2 w-2.5 border-l border-b border-white/[0.1] rounded-bl-[4px]"
          style={{ left: 20 + (depth - 1) * 24 + 8 }}
          aria-hidden="true"
        />
      )}
      {depth >= 2 && (
        <span
          className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/[0.07]"
          style={{ left: 28 }}
          aria-hidden="true"
        />
      )}

      {dropPosition === 'before' && (
        <div className="pointer-events-none absolute top-0 left-3 right-3 h-[2px] bg-[#5E6AD2] z-10" />
      )}
      {dropPosition === 'after' && (
        <div className="pointer-events-none absolute bottom-0 left-3 right-3 h-[2px] bg-[#5E6AD2] z-10" />
      )}

      {canReorder && !isEditing && (
        <GripVertical
          className="absolute left-1.5 w-3 h-3 text-muted opacity-55 hover:opacity-100 focus:opacity-100 transition-opacity pointer-events-none"
          aria-hidden="true"
        />
      )}

      {/* Multi-select Checkbox */}
      <button
        type="button"
        aria-label={`Select ${issue.id}`}
        onClick={(e) => {
          e.stopPropagation();
          if (e.shiftKey) {
            workspaceStore.selectRangeTo(issue.id);
          } else {
            workspaceStore.toggleSelect(issue.id);
          }
        }}
        className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-opacity ${
          isSelected
            ? 'bg-[#5E6AD2] border-[#5E6AD2] text-white opacity-100'
            : isFocused
              ? 'border-white/25 opacity-100 hover:border-white/50'
              : 'border-white/20 opacity-55 hover:opacity-100 focus:opacity-100 transition-opacity hover:border-white/45'
        }`}
      >
        {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
      </button>

      {/* Priority Picker Trigger */}
      {visibleProps.has('priority') && (
        <button
          type="button"
          title={`Priority: ${PRIORITY_META[issue.priority].label} (P)`}
          onClick={(e) => {
            e.stopPropagation();
            workspaceStore.focusIssue(issue.id);
            workspaceStore.openPicker(
              'priority',
              issue.id,
              e.currentTarget.getBoundingClientRect()
            );
          }}
          className="w-5 h-5 rounded-[4px] hover:bg-white/[0.08] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <PriorityIcon priority={issue.priority} className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Tabular Issue ID */}
      {visibleProps.has('id') && (
        <span className="w-[72px] shrink-0 text-[12px] font-mono text-muted tabular-nums">
          {issue.identifier}
        </span>
      )}

      {/* Status Picker Trigger */}
      {visibleProps.has('status') && (() => {
        const statusDef = issue.statusDef;
        return (
          <button
            type="button"
            title={`Status: ${statusDef.name} (S)`}
            onClick={(e) => {
              e.stopPropagation();
              workspaceStore.focusIssue(issue.id);
              workspaceStore.openPicker('status', issue.id);
            }}
            className="w-5 h-5 rounded-[4px] hover:bg-white/[0.08] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <StatusIcon
              status={issue.status}
              category={statusDef.category}
              color={statusDef.color}
              startedProgress={workspaceStore.getStartedProgress(issue.status)}
              className="w-3.5 h-3.5"
            />
          </button>
        );
      })()}

      {/* Expand/Collapse Sub-issues Toggle */}
      {hasVisibleChildren && (
        <button
          type="button"
          aria-label={isCollapsed ? 'Expand sub-issues' : 'Collapse sub-issues'}
          title={isCollapsed ? 'Expand sub-issues (→)' : 'Collapse sub-issues (←)'}
          onClick={(e) => {
            e.stopPropagation();
            workspaceStore.toggleParentExpanded(issue.id);
          }}
          className="w-4 h-4 -mx-0.5 rounded-[4px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] shrink-0 cursor-pointer"
        >
          {isCollapsed ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      )}

      {/* Title or Inline Rename Input */}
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
          className="flex-1 min-w-0 h-6 px-2 -mx-2 rounded-[4px] bg-[#0B0C0F] border border-[#5E6AD2]/80 text-[13px] font-medium text-zinc-100 focus:outline-none"
        />
      ) : (
        <div className="flex-1 min-w-0 flex items-center gap-1.5">
          {promotedParentId && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                workspaceStore.openIssueDetail(promotedParentId);
              }}
              title={`Parent issue: ${promotedParentId}`}
              className="text-[11px] font-mono text-muted hover:text-[#8A94F0] shrink-0 cursor-pointer whitespace-nowrap"
            >
              {promotedParentId} ›
            </button>
          )}
          <span className="truncate text-[13px] text-zinc-100 font-medium">
            {issue.title}
          </span>
          {(issue.blockedByIds.length > 0 || issue.duplicateOfId) && (
            <span
              className="hidden sm:inline-flex items-center text-amber-400/90 shrink-0"
              title={
                issue.duplicateOfId
                  ? `Duplicate of ${issue.duplicateOfId}`
                  : `Blocked by ${issue.blockedByIds.join(', ')}`
              }
            >
              {issue.duplicateOfId ? (
                <GitMerge className="w-3 h-3 text-muted" />
              ) : (
                <AlertTriangle className="w-3 h-3" />
              )}
            </span>
          )}
          <button
            type="button"
            title="Rename title (R)"
            aria-label={`Rename ${issue.id}`}
            onClick={(e) => {
              e.stopPropagation();
              workspaceStore.startInlineRename(issue.id);
            }}
            className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.07] opacity-55 hover:opacity-100 focus:opacity-100 transition-opacity shrink-0 cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Compact Outlined Hairline Property Chips (Linear-style) */}
      <div className="shrink-0 flex items-center gap-1.5">
        {/* Sub-issue Progress Chip */}
        {visibleProps.has('subIssues') && subProgress.total > 0 && (() => {
          const pct = Math.min(1, Math.max(0, subProgress.done / subProgress.total));
          const r = 4.5;
          const c = 2 * Math.PI * r;
          const dashOffset = c * (1 - pct);
          return (
            <button
              type="button"
              onClick={(e) => {
                if (!hasVisibleChildren) return;
                e.stopPropagation();
                workspaceStore.toggleParentExpanded(issue.id);
              }}
              className={`hidden sm:inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border border-white/[0.09] bg-white/[0.025] text-[12px] font-mono text-zinc-300 tabular-nums shrink-0 ${
                hasVisibleChildren ? 'hover:bg-white/[0.07] hover:text-zinc-100 cursor-pointer' : ''
              }`}
              title={`${subProgress.done} of ${subProgress.total} sub-issues completed`}
            >
              <svg viewBox="0 0 12 12" className="w-3 h-3 -rotate-90 shrink-0" aria-hidden="true">
                <circle
                  cx="6"
                  cy="6"
                  r={r}
                  fill="none"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="1.5"
                />
                {pct > 0 && (
                  <circle
                    cx="6"
                    cy="6"
                    r={r}
                    fill="none"
                    stroke="#7C86E8"
                    strokeWidth="1.5"
                    strokeDasharray={c}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <span>
                {subProgress.done}/{subProgress.total}
              </span>
            </button>
          );
        })()}

        {/* Label Chips */}
        {visibleProps.has('labels') && issue.labels.length > 0 && (
          <div className="hidden lg:inline-flex items-center gap-1.5 shrink-0">
            {issue.labels.slice(0, 2).map((lblId) => {
              const lbl = labelsMap.get(lblId);
              if (!lbl) return null;
              return (
                <button
                  key={lbl.id}
                  type="button"
                  title="Edit labels (L)"
                  onClick={(e) => {
                    e.stopPropagation();
                    workspaceStore.focusIssue(issue.id);
                    workspaceStore.openPicker(
                      'labels',
                      issue.id,
                      e.currentTarget.getBoundingClientRect()
                    );
                  }}
                  className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border border-white/[0.09] bg-white/[0.025] hover:bg-white/[0.07] text-[12px] text-zinc-300 hover:text-zinc-100 max-w-[132px] shrink-0 cursor-pointer"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: lbl.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{lbl.name}</span>
                </button>
              );
            })}
            {issue.labels.length > 2 && (
              <button
                type="button"
                title="Edit labels (L)"
                onClick={(e) => {
                  e.stopPropagation();
                  workspaceStore.focusIssue(issue.id);
                  workspaceStore.openPicker(
                    'labels',
                    issue.id,
                    e.currentTarget.getBoundingClientRect()
                  );
                }}
                className="inline-flex items-center h-6 px-2 rounded-full border border-white/[0.09] bg-white/[0.025] hover:bg-white/[0.07] text-[11px] font-mono text-muted shrink-0 cursor-pointer"
              >
                +{issue.labels.length - 2}
              </button>
            )}
          </div>
        )}

        {/* Project Chip (linked entity: navigates to project details; change via Issue Details or ⇧P) */}
        {visibleProps.has('project') && project && (
          <button
            type="button"
            title={`Open project: ${project.name}`}
            aria-label={`Open project ${project.name}`}
            onClick={(e) => {
              e.stopPropagation();
              workspaceStore.setView('project', project.id);
            }}
            className="hidden md:inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border border-white/[0.09] bg-white/[0.025] hover:bg-white/[0.07] max-w-[176px] shrink-0 text-[12px] text-zinc-300 hover:text-zinc-100 truncate cursor-pointer"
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

        {/* Milestone Chip (linked entity: navigates to project milestone view; change via Issue Details or ⇧M) */}
        {visibleProps.has('milestone') && issue.milestone && (
          <button
            type="button"
            title={`Open milestone: ${issue.milestone.title}`}
            aria-label={`Open milestone ${issue.milestone.title}`}
            onClick={(e) => {
              e.stopPropagation();
              if (issue.projectId) {
                workspaceStore.filterIssuesByMilestone(
                  issue.projectId,
                  issue.milestone!.id
                );
              }
            }}
            className="hidden xl:inline-flex items-center gap-1 h-6 px-2.5 rounded-full border border-white/[0.09] bg-white/[0.025] hover:bg-white/[0.07] max-w-[132px] shrink-0 text-[12px] text-zinc-300 hover:text-zinc-100 truncate cursor-pointer"
          >
            <span className="truncate">{issue.milestone.title}</span>
          </button>
        )}

        {/* Estimate Chip (⇧E) */}
        {visibleProps.has('estimate') && issue.estimate !== null && (
          <button
            type="button"
            title={`Estimate: ${issue.estimate} pts (⇧E)`}
            onClick={(e) => {
              e.stopPropagation();
              workspaceStore.focusIssue(issue.id);
              workspaceStore.openPicker(
                'estimate',
                issue.id,
                e.currentTarget.getBoundingClientRect()
              );
            }}
            className="hidden xl:inline-flex items-center h-6 px-2.5 rounded-full border border-white/[0.09] bg-white/[0.025] hover:bg-white/[0.07] shrink-0 text-[12px] font-mono tabular-nums text-zinc-300 hover:text-zinc-100 cursor-pointer"
          >
            {issue.estimate}pt
          </button>
        )}

        {/* Due Date Chip (⇧D) */}
        {visibleProps.has('dueDate') && issue.dueDate !== null && (
          <button
            type="button"
            title={`Due ${formatShortDate(issue.dueDate)} (⇧D)`}
            onClick={(e) => {
              e.stopPropagation();
              workspaceStore.focusIssue(issue.id);
              workspaceStore.openPicker(
                'dueDate',
                issue.id,
                e.currentTarget.getBoundingClientRect()
              );
            }}
            className={`hidden md:inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border shrink-0 text-[12px] font-mono tabular-nums cursor-pointer ${
              dueState === 'overdue'
                ? 'border-red-500/35 bg-red-500/[0.06] text-red-400 hover:bg-red-500/[0.12]'
                : dueState === 'soon'
                  ? 'border-amber-500/35 bg-amber-500/[0.06] text-amber-400 hover:bg-amber-500/[0.12]'
                  : 'border-white/[0.09] bg-white/[0.025] text-zinc-300 hover:bg-white/[0.07]'
            }`}
          >
            <Calendar className="w-3 h-3 shrink-0" />
            <span className="truncate">{formatDueDateLabel(issue.dueDate)}</span>
          </button>
        )}

        {/* Fixed Right-Aligned Plain Date Column (Linear-style) */}
        {visibleProps.has('updatedAt') && (
          <span
            title={`Updated ${formatShortDate(issue.updatedAt)}`}
            className="hidden sm:inline-block w-[56px] text-right shrink-0 text-[12px] font-mono text-muted tabular-nums whitespace-nowrap"
          >
            {formatShortDate(issue.updatedAt)}
          </span>
        )}
      </div>
    </div>
  );
});

export const VirtualizedIssueList = observer(function VirtualizedIssueList() {
  const containerRef = useRef<HTMLDivElement>(null);
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const draggedIdsRef = useRef<string[] | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(720);
  const [dropIndicator, setDropIndicator] = useState<{
    issueId: string;
    position: 'before' | 'after';
  } | null>(null);

  const issues = workspaceStore.filteredIssues;
  const isLoaded = workspaceStore.isLoaded;
  const activeView = workspaceStore.activeView;
  const groupBy = workspaceStore.groupBy;
  const subIssueMode = workspaceStore.subIssueMode;
  const rowHeight = workspaceStore.rowDensity === 'compact' ? 36 : 44;
  const showEmptyGroups = workspaceStore.showEmptyGroups;
  const canManualReorder = workspaceStore.canManualReorderList;
  const activeIssueId = workspaceStore.activeIssueId;
  const editingIssueId = workspaceStore.editingIssueId;
  const inputMode = workspaceStore.inputMode;
  const hasFilters = Boolean(
    workspaceStore.searchQuery || workspaceStore.activeFilters.length > 0
  );

  // Reset deadzone anchor whenever keyboard mode activates
  useEffect(() => {
    if (inputMode === 'keyboard') {
      lastPointerPosRef.current = null;
    }
  }, [inputMode]);

  const handleRowPointerMove = useCallback(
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
        if (dist < POINTER_DEADZONE_PX) {
          return;
        }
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

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
      setScrollTop(0);
    }
  }, [activeView, workspaceStore.activeProjectId]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    setViewportHeight(el.clientHeight);
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setViewportHeight(entry.contentRect.height);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const collapsedSignature = Array.from(workspaceStore.collapsedGroups).join(',');
  const expandedParentsSignature = Array.from(
    workspaceStore.expandedParentIds
  ).join(',');
  const parentSignature = issues
    .map((i) => `${i.id}:${i.parentId ?? ''}`)
    .join(',');
  const hierarchyContext = workspaceStore.filteredHierarchyContext;

  const { flatRows, offsets, totalHeight, issueIndexMap } = useMemo(() => {
    const rows: FlatRow[] = [];
    const { topLevelIssues, childrenByParent } = hierarchyContext;
    const pushBucket = (bucket: IssueModel[]) => {
      const items = buildHierarchicalBucket(
        bucket,
        subIssueMode,
        workspaceStore.expandedParentIds,
        childrenByParent
      );
      for (const item of items) {
        rows.push({
          type: 'issue',
          key: item.issue.id,
          issue: item.issue,
          depth: item.depth,
          promotedParentId: item.promotedParentId,
          hasVisibleChildren: item.hasVisibleChildren,
          isCollapsed: item.isCollapsed,
        });
      }
    };

    if (groupBy === 'none') {
      pushBucket(topLevelIssues);
    } else if (groupBy === 'status') {
      if (workspaceStore.isCrossDomainView) {
        const order = STATUS_DISPLAY_CATEGORY_ORDER;
        const buckets = new Map<StatusCategory, IssueModel[]>();
        for (const cat of order) buckets.set(cat, []);
        for (const issue of topLevelIssues) {
          const cat = workspaceStore.getStatusCategory(issue.status);
          buckets.get(cat)?.push(issue);
        }
        for (const cat of order) {
          const list = buckets.get(cat) ?? [];
          const hierarchicalCount =
            subIssueMode === 'hidden' ? list.filter((i) => !i.parentId).length : list.length;
          if (!showEmptyGroups && hierarchicalCount === 0) continue;
          const meta = STATUS_CATEGORY_META[cat];
          const groupKey = `status-cat:${cat}`;
          const collapsed = workspaceStore.collapsedGroups.has(groupKey);
          rows.push({
            type: 'header',
            key: groupKey,
            label: meta.label,
            count: hierarchicalCount,
            status: workspaceStore.categoryDefaultStatusIdForDomain(
              workspaceStore.defaultDomainId,
              cat
            ),
            statusCategory: cat,
            statusColor: meta.defaultColor,
            collapsed,
          });
          if (!collapsed) {
            pushBucket(list);
          }
        }
      } else {
        const buckets = new Map<IssueStatus, IssueModel[]>();
        const orderedDefs = [
          ...workspaceStore.orderedWorkflowStatesForDomain(workspaceStore.effectiveDomainId),
        ];
        const knownIds = new Set(orderedDefs.map((d) => d.id));
        for (const d of orderedDefs) buckets.set(d.id, []);
        for (const issue of topLevelIssues) {
          if (!knownIds.has(issue.status)) {
            knownIds.add(issue.status);
            orderedDefs.push(workspaceStore.getStatusDef(issue.status));
            buckets.set(issue.status, []);
          }
          buckets.get(issue.status)!.push(issue);
        }
        for (const def of orderedDefs) {
          const list = buckets.get(def.id) ?? [];
          const hierarchicalCount =
            subIssueMode === 'hidden' ? list.filter((i) => !i.parentId).length : list.length;
          if (!showEmptyGroups && hierarchicalCount === 0) continue;
          const groupKey = `status:${def.id}`;
          const collapsed = workspaceStore.collapsedGroups.has(groupKey);
          rows.push({
            type: 'header',
            key: groupKey,
            label: def.name,
            count: hierarchicalCount,
            status: def.id,
            statusCategory: def.category,
            statusColor: def.color,
            collapsed,
          });
          if (!collapsed) {
            pushBucket(list);
          }
        }
      }
    } else if (groupBy === 'domain') {
      const domains = workspaceStore.orderedDomains;
      const buckets = new Map<string, IssueModel[]>();
      for (const d of domains) buckets.set(d.id, []);
      for (const issue of topLevelIssues) {
        const k = issue.domainId || workspaceStore.defaultDomainId;
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k)!.push(issue);
      }
      for (const d of domains) {
        const list = buckets.get(d.id) ?? [];
        const hierarchicalCount =
          subIssueMode === 'hidden' ? list.filter((i) => !i.parentId).length : list.length;
        if (!showEmptyGroups && hierarchicalCount === 0) continue;
        const groupKey = `domain:${d.id}`;
        const collapsed = workspaceStore.collapsedGroups.has(groupKey);
        rows.push({
          type: 'header',
          key: groupKey,
          label: `${d.name} (${d.key})`,
          count: hierarchicalCount,
          domainId: d.id,
          domainIcon: d.icon,
          projectColor: d.color,
          collapsed,
        });
        if (!collapsed) {
          pushBucket(list);
        }
      }
    } else if (groupBy === 'priority') {
      const buckets = new Map<IssuePriority, IssueModel[]>();
      const order: IssuePriority[] = ['urgent', 'high', 'medium', 'low', 'none'];
      for (const p of order) buckets.set(p, []);
      for (const issue of topLevelIssues) buckets.get(issue.priority)?.push(issue);
      for (const p of order) {
        const list = buckets.get(p) ?? [];
        const hierarchicalCount =
          subIssueMode === 'hidden' ? list.filter((i) => !i.parentId).length : list.length;
        if (!showEmptyGroups && hierarchicalCount === 0) continue;
        const groupKey = `priority:${p}`;
        const collapsed = workspaceStore.collapsedGroups.has(groupKey);
        rows.push({
          type: 'header',
          key: groupKey,
          label: PRIORITY_META[p].label,
          count: hierarchicalCount,
          priority: p,
          collapsed,
        });
        if (!collapsed) {
          pushBucket(list);
        }
      }
    } else if (groupBy === 'label') {
      const buckets = new Map<string, IssueModel[]>();
      const issueLabels = workspaceStore.issueLabels;
      for (const l of issueLabels) buckets.set(l.id, []);
      buckets.set('none', []);
      for (const issue of topLevelIssues) {
        const k = issue.labels[0] ?? 'none';
        const arr = buckets.get(k);
        if (arr) arr.push(issue);
        else buckets.get('none')!.push(issue);
      }
      const keys = [...issueLabels.map((l) => l.id), 'none'];
      for (const k of keys) {
        const list = buckets.get(k) ?? [];
        const hierarchicalCount =
          subIssueMode === 'hidden' ? list.filter((i) => !i.parentId).length : list.length;
        if (!showEmptyGroups && hierarchicalCount === 0) continue;
        const lbl = workspaceStore.labelsById.get(k);
        const groupKey = `label:${k}`;
        const collapsed = workspaceStore.collapsedGroups.has(groupKey);
        rows.push({
          type: 'header',
          key: groupKey,
          label: lbl ? lbl.name : 'No label',
          count: hierarchicalCount,
          labelId: lbl?.id,
          projectColor: lbl?.color,
          collapsed,
        });
        if (!collapsed) {
          pushBucket(list);
        }
      }
    } else {
      const buckets = new Map<string, IssueModel[]>();
      for (const p of workspaceStore.projects) buckets.set(p.id, []);
      buckets.set('none', []);
      for (const issue of topLevelIssues) {
        const k = issue.projectId ?? 'none';
        const arr = buckets.get(k);
        if (arr) arr.push(issue);
        else buckets.get('none')!.push(issue);
      }
      const keys = [...workspaceStore.projects.map((p) => p.id), 'none'];
      for (const k of keys) {
        const list = buckets.get(k) ?? [];
        const hierarchicalCount =
          subIssueMode === 'hidden' ? list.filter((i) => !i.parentId).length : list.length;
        if (!showEmptyGroups && hierarchicalCount === 0) continue;
        const proj = workspaceStore.projectsById.get(k);
        const groupKey = `project:${k}`;
        const collapsed = workspaceStore.collapsedGroups.has(groupKey);
        rows.push({
          type: 'header',
          key: groupKey,
          label: proj ? proj.name : 'No project',
          count: hierarchicalCount,
          projectId: proj?.id,
          projectColor: proj?.color,
          collapsed,
        });
        if (!collapsed) {
          pushBucket(list);
        }
      }
    }

    const offs = new Int32Array(rows.length);
    const idxMap = new Map<string, number>();
    let y = 0;
    for (let i = 0; i < rows.length; i++) {
      offs[i] = y;
      const r = rows[i];
      if (r.type === 'issue') {
        idxMap.set(r.issue.id, i);
        y += rowHeight;
      } else {
        y += HEADER_HEIGHT;
      }
    }

    return {
      flatRows: rows,
      offsets: offs,
      totalHeight: y,
      issueIndexMap: idxMap,
    };
  }, [
    hierarchyContext,
    groupBy,
    subIssueMode,
    rowHeight,
    showEmptyGroups,
    collapsedSignature,
    expandedParentsSignature,
    parentSignature,
    workspaceStore.projects,
    workspaceStore.labels,
    workspaceStore.workflowStates,
  ]);

  useEffect(() => {
    const el = containerRef.current;
    const targetId = editingIssueId ?? activeIssueId;
    if (!el || !targetId) return;
    const rowIdx = issueIndexMap.get(targetId);
    if (rowIdx === undefined) return;

    const rowTop = offsets[rowIdx];
    const rowBottom = rowTop + rowHeight;
    const viewTop = el.scrollTop + 4;
    const viewBottom = el.scrollTop + el.clientHeight - 4;

    if (rowTop < viewTop) {
      el.scrollTop = Math.max(0, rowTop - 8);
    } else if (rowBottom > viewBottom) {
      el.scrollTop = rowBottom - el.clientHeight + 8;
    }
  }, [activeIssueId, editingIssueId, issueIndexMap, offsets, rowHeight]);

  const visibleSlice = useMemo(() => {
    if (flatRows.length === 0) return [];
    const minY = Math.max(0, scrollTop - OVERSCAN_PX);
    const maxY = scrollTop + viewportHeight + OVERSCAN_PX;

    let lo = 0;
    let hi = flatRows.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const rowH = flatRows[mid].type === 'header' ? HEADER_HEIGHT : rowHeight;
      if (offsets[mid] + rowH < minY) lo = mid + 1;
      else hi = mid;
    }

    const items: { row: FlatRow; top: number }[] = [];
    for (let i = lo; i < flatRows.length; i++) {
      const top = offsets[i];
      if (top > maxY) break;
      items.push({ row: flatRows[i], top });
    }
    return items;
  }, [flatRows, offsets, scrollTop, viewportHeight, rowHeight]);

  const handleDragStartRow = useCallback((ids: string[]) => {
    draggedIdsRef.current = ids;
  }, []);

  const handleDragOverRow = useCallback(
    (targetId: string, pos: 'before' | 'after') => {
      setDropIndicator((prev) =>
        prev?.issueId === targetId && prev.position === pos
          ? prev
          : { issueId: targetId, position: pos }
      );
    },
    []
  );

  const handleDropRow = useCallback(
    (e: React.DragEvent, targetId: string, pos: 'before' | 'after') => {
      const raw = e.dataTransfer.getData('text/plain');
      const ids =
        draggedIdsRef.current ??
        (raw ? raw.split(',').filter(Boolean) : []);
      draggedIdsRef.current = null;
      setDropIndicator(null);
      if (ids.length === 0 || ids.includes(targetId)) return;
      workspaceStore.reorderIssues(ids, targetId, pos);
    },
    []
  );

  const handleDragEndRow = useCallback(() => {
    draggedIdsRef.current = null;
    setDropIndicator(null);
  }, []);

  if (!isLoaded) {
    return (
      <div className="flex-1 overflow-hidden px-4 py-2 space-y-1">
        {Array.from({ length: 14 }).map((_, idx) => (
          <div
            key={idx}
            className="h-[44px] rounded-[4px] bg-white/[0.02] animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (issues.length === 0 || flatRows.length === 0) {
    const emptyKind = hasFilters
      ? 'filtered'
      : activeView === 'triage'
        ? 'triage'
        : activeView === 'focus'
          ? 'focus'
          : activeView === 'backlog'
            ? 'backlog'
            : 'default';

    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 pb-[14vh] text-center">
        <div className="max-w-sm space-y-3">
          <div className="opacity-65">
            <EmptyStateArt kind={emptyKind} />
          </div>
          <p className="text-[14px] font-medium text-zinc-200">
            {hasFilters
              ? 'No issues match these filters'
              : activeView === 'triage'
                ? 'Triage is clear'
                : activeView === 'backlog'
                  ? 'Backlog is empty'
                  : issues.length > 0 && subIssueMode === 'hidden'
                    ? 'Only sub-issues match here'
                    : 'No issues yet'}
          </p>
          <p className="text-[13px] text-muted leading-relaxed">
            {hasFilters
              ? 'Clear active filter rules or press C to create a matching issue.'
              : activeView === 'triage'
                ? 'Everything incoming has been reviewed. Press C to log new work.'
                : issues.length > 0 && subIssueMode === 'hidden'
                  ? 'Switch Sub-issues to Nested in Display options (⇧V) to view them.'
                  : 'Press C to create your first issue, or load sample data via ⌘K.'}
          </p>
          <div className="pt-1.5 flex items-center justify-center gap-2">
            {hasFilters ? (
              <button
                type="button"
                onClick={() => workspaceStore.clearFilters()}
                className="h-8 px-3.5 rounded-[6px] bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-[12px] font-medium text-zinc-200 transition-colors cursor-pointer"
              >
                Clear filters
              </button>
            ) : issues.length > 0 && subIssueMode === 'hidden' ? (
              <button
                type="button"
                onClick={() =>
                  workspaceStore.updateDisplayConfig({ subIssueMode: 'nested' })
                }
                className="h-8 px-3.5 rounded-[6px] bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-[12px] font-medium text-zinc-200 transition-colors cursor-pointer"
              >
                Show nested sub-issues
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => workspaceStore.setQuickCreateOpen(true)}
              className="h-8 px-3.5 rounded-[6px] bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-[12px] font-medium text-zinc-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-zinc-300" />
              New issue
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hiddenCount = workspaceStore.hiddenByDisplayCount;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div
        ref={containerRef}
        data-input-mode={inputMode}
        onPointerDown={() => workspaceStore.setInputMode('pointer')}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        className="flex-1 overflow-y-auto relative focus:outline-none"
        role="listbox"
        aria-label="Issues"
      >
        <div style={{ height: totalHeight, position: 'relative' }}>
          {visibleSlice.map(({ row, top }) => {
            if (row.type === 'header') {
              return (
                <div
                  key={row.key}
                  style={{
                    position: 'absolute',
                    top,
                    left: 0,
                    right: 0,
                    height: HEADER_HEIGHT,
                  }}
                  onClick={() => workspaceStore.toggleGroup(row.key)}
                  className="px-5 flex items-center justify-between gap-2 bg-[#19191E] border-y border-white/[0.04] text-[12px] font-medium text-zinc-200 cursor-pointer select-none hover:bg-[#1E1E24] group/hdr"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {row.collapsed ? (
                      <ChevronRight className="w-3.5 h-3.5 text-muted" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-muted" />
                    )}
                    {row.status && (
                      <StatusIcon
                        status={row.status}
                        category={row.statusCategory}
                        color={row.statusColor}
                        startedProgress={workspaceStore.getStartedProgress(row.status)}
                        className="w-3.5 h-3.5"
                      />
                    )}
                    {row.priority && <PriorityIcon priority={row.priority} className="w-3.5 h-3.5" />}
                    {row.domainId && row.projectColor ? (
                      <ProjectBadge
                        color={row.projectColor}
                        icon={row.domainIcon}
                        fallbackKey={row.domainId}
                        size="xs"
                      />
                    ) : (
                      row.projectColor && (
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: row.projectColor }}
                          aria-hidden="true"
                        />
                      )
                    )}
                    <span className="truncate">{row.label}</span>
                    <span className="text-muted font-mono tabular-nums text-[11px]">
                      {row.count}
                    </span>
                  </div>

                  <button
                    type="button"
                    aria-label={`Add issue to ${row.label}`}
                    title={`New issue in ${row.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      workspaceStore.setQuickCreateOpen(true, {
                        status: row.status,
                        priority: row.priority,
                        projectId: row.projectId,
                        domainId: row.domainId,
                        labelId: row.labelId,
                      });
                    }}
                    className="w-5 h-5 rounded-[4px] flex items-center justify-center text-muted hover:text-zinc-100 hover:bg-white/[0.08] opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            }

            return (
              <IssueRow
                key={row.key}
                issue={row.issue}
                depth={row.depth}
                promotedParentId={row.promotedParentId}
                hasVisibleChildren={row.hasVisibleChildren}
                isCollapsed={row.isCollapsed}
                top={top}
                rowHeight={rowHeight}
                canReorder={canManualReorder}
                dropPosition={
                  dropIndicator?.issueId === row.issue.id
                    ? dropIndicator.position
                    : null
                }
                onRowPointerMove={handleRowPointerMove}
                onDragStartRow={handleDragStartRow}
                onDragOverRow={handleDragOverRow}
                onDropRow={handleDropRow}
                onDragEndRow={handleDragEndRow}
              />
            );
          })}
        </div>
      </div>

      {hiddenCount > 0 && (
        <div className="h-9 px-5 shrink-0 flex items-center justify-center gap-2 border-t border-white/[0.05] bg-[#131316] text-[12px] text-muted">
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
