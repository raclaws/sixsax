import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Archive,
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUp,
  ArrowUpToLine,
  Calendar,
  CalendarOff,
  Check,
  ChevronRight,
  CircleDot,
  Copy,
  CornerDownRight,
  ExternalLink,
  FileText,
  Flag,
  FolderKanban,
  Gauge,
  GitBranch,
  GitMerge,
  Layers,
  Link2,
  List,
  Maximize2,
  MoreHorizontal,
  Move,
  Pencil,
  RotateCcw,
  Signal,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { workspaceStore } from '../store/workspaceStore';
import { PickerMode } from '../types/issue';
import { ContextualPicker } from './ContextualPicker';

interface MenuSeparatorEntry {
  kind: 'separator';
  id: string;
}

interface MenuActionItem {
  kind: 'item';
  id: string;
  label: string;
  icon: typeof Tag;
  shortcut?: string[];
  danger?: boolean;
  accent?: boolean;
  onSelect: () => void;
}

interface SubmenuActionEntry {
  id: string;
  label: string;
  icon: typeof Tag;
  shortcut?: string[];
  danger?: boolean;
  onSelect?: () => void;
  /** Optional inline picker swap inside the same submenu slot */
  drillPickerMode?: Exclude<PickerMode, null>;
}

interface MenuSubmenuEntry {
  kind: 'submenu';
  id: string;
  label: string;
  icon: typeof Tag;
  shortcut?: string[];
  submenu:
    | {
        type: 'picker';
        pickerMode: Exclude<PickerMode, null>;
        targetLabel: string;
        targetIds: string[];
        projectTargetId: string | null;
      }
    | {
        type: 'actions';
        title: string;
        items: SubmenuActionEntry[];
        targetLabel: string;
        targetIds: string[];
        projectTargetId: string | null;
      };
}

type MenuEntry = MenuActionItem | MenuSubmenuEntry | MenuSeparatorEntry;

function PlainShortcut({ tokens }: { tokens?: string[] }) {
  if (!tokens || tokens.length === 0) return null;
  return (
    <span className="text-[11px] font-mono text-muted tracking-wide shrink-0 tabular-nums">
      {tokens.join(' ')}
    </span>
  );
}

/**
 * Simple horizontal corridor test so moving diagonally from an active parent
 * row toward its open submenu doesn't prematurely switch to an adjacent row.
 */
function isMovingTowardSubmenu(
  prevX: number,
  prevY: number,
  curX: number,
  curY: number,
  subRect: DOMRect
): boolean {
  const isRightSide = subRect.left >= prevX - 24;
  if (isRightSide && curX < prevX) return false;
  if (!isRightSide && curX > prevX) return false;
  if (Math.abs(curX - prevX) < 1) return false;

  const targetX = isRightSide ? subRect.left : subRect.right;
  const dxTotal = targetX - prevX;
  const dxCur = curX - prevX;
  if (dxTotal === 0) return false;
  const t = dxCur / dxTotal;
  if (t <= 0 || t > 1.05) return false;

  const topAtX = prevY + (subRect.top - 12 - prevY) * t;
  const bottomAtX = prevY + (subRect.bottom + 12 - prevY) * t;
  return curY >= Math.min(topAtX, bottomAtX) && curY <= Math.max(topAtX, bottomAtX);
}

let pendingDismissTarget: Node | null = null;
let pendingDismissAt = 0;
let pendingDismissTimer: number | null = null;

function clearPendingDismissClick() {
  pendingDismissTarget = null;
  pendingDismissAt = 0;
  if (pendingDismissTimer !== null) {
    window.clearTimeout(pendingDismissTimer);
    pendingDismissTimer = null;
  }
}

function isSameDismissInteraction(orig: Node | null, current: Node | null): boolean {
  if (!orig || !current) return false;
  if (orig === current || orig.contains(current) || current.contains(orig)) {
    return true;
  }
  const origEl = orig instanceof Element ? orig : orig.parentElement;
  const curEl = current instanceof Element ? current : current.parentElement;
  if (!origEl || !curEl) return false;
  const selector = 'button, a, [role="option"], [role="button"], [role="tab"]';
  const origControl = origEl.closest(selector);
  const curControl = curEl.closest(selector);
  return Boolean(origControl && curControl && origControl === curControl);
}

function handleSuppressedClickAfterDismiss(e: MouseEvent) {
  window.removeEventListener('click', handleSuppressedClickAfterDismiss, true);
  const orig = pendingDismissTarget;
  const elapsed = Date.now() - pendingDismissAt;
  clearPendingDismissClick();
  if (!orig || elapsed > 2000) return;
  if (isSameDismissInteraction(orig, e.target as Node | null)) {
    e.preventDefault();
    e.stopPropagation();
  }
}

export const ContextMenu = observer(function ContextMenu() {
  const menu = workspaceStore.contextMenu;
  const menuRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const hoverTimerRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  const [pos, setPos] = useState<{ left: number; top: number }>(() => ({
    left: menu?.x ?? 0,
    top: menu?.y ?? 0,
  }));
  const [subPos, setSubPos] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const [openSubmenuId, setOpenSubmenuId] = useState<string | null>(null);
  const [subFocusActive, setSubFocusActive] = useState(false);
  const [subActiveIndex, setSubActiveIndex] = useState(0);
  const [drillPickerMode, setDrillPickerMode] =
    useState<Exclude<PickerMode, null> | null>(null);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  const closeAll = useCallback(() => {
    clearHoverTimer();
    setOpenSubmenuId(null);
    setSubFocusActive(false);
    setDrillPickerMode(null);
    workspaceStore.closeContextMenu();
  }, [clearHoverTimer]);

  const closeSubmenuOnly = useCallback(() => {
    clearHoverTimer();
    setOpenSubmenuId(null);
    setSubFocusActive(false);
    setDrillPickerMode(null);
    menuRef.current?.focus();
  }, [clearHoverTimer]);

  const built = useMemo((): { ariaLabel: string; entries: MenuEntry[] } | null => {
    if (!menu) return null;

    if (menu.kind === 'issue') {
      const targetIssue = workspaceStore.issuesById.get(menu.issueId);
      if (!targetIssue) return null;

      const targets =
        workspaceStore.selectedIds.size > 1 &&
        workspaceStore.selectedIds.has(menu.issueId)
          ? Array.from(workspaceStore.selectedIds)
          : [menu.issueId];
      const isMulti = targets.length > 1;
      const targetLabel = isMulti
        ? `${targets.length} selected issues`
        : targetIssue.id;

      const entries: MenuEntry[] = [];
      const showTriage =
        workspaceStore.activeView === 'triage' ||
        (!isMulti && targetIssue.statusCategory === 'triage');

      if (showTriage) {
        const acceptStatus = workspaceStore.defaultIssueStatusId;
        const acceptDef = workspaceStore.getStatusDef(acceptStatus);
        entries.push(
          {
            kind: 'item',
            id: 'triage-accept',
            label: `Accept to ${acceptDef.name}`,
            icon: Check,
            shortcut: ['1'],
            accent: true,
            onSelect: () => {
              closeAll();
              workspaceStore.patchIssues(
                targets,
                { status: acceptStatus },
                `Accepted to ${acceptDef.name}`,
                { clearSelection: isMulti }
              );
            },
          },
          {
            kind: 'item',
            id: 'triage-decline',
            label: 'Decline',
            icon: X,
            shortcut: ['D'],
            onSelect: () => {
              closeAll();
              workspaceStore.requestDeclineTriage(targets);
            },
          }
        );
        if (!isMulti) {
          entries.push({
            kind: 'submenu',
            id: 'triage-duplicate',
            label: 'Mark as duplicate',
            icon: GitMerge,
            submenu: {
              type: 'picker',
              pickerMode: 'duplicate',
              targetLabel,
              targetIds: targets,
              projectTargetId: null,
            },
          });
        }
        entries.push({ kind: 'separator', id: 'sep-triage' });
      }

      const hasAnyDueDate = isMulti
        ? targets.some(
            (id) => (workspaceStore.issuesById.get(id)?.dueDate ?? null) !== null
          )
        : targetIssue.dueDate !== null;

      const morePropsItems: SubmenuActionEntry[] = [
        {
          id: 'more-parent',
          label: 'Set parent issue',
          icon: CornerDownRight,
          shortcut: ['⌘', '⇧', 'U'],
          drillPickerMode: 'parent',
        },
      ];

      if (hasAnyDueDate) {
        morePropsItems.push({
          id: 'more-due-clear',
          label: 'Remove due date',
          icon: CalendarOff,
          shortcut: ['⌘', '⇧', 'D'],
          onSelect: () => {
            closeAll();
            workspaceStore.patchIssues(
              targets,
              { dueDate: null },
              'Removed due date'
            );
          },
        });
      }

      if (!isMulti) {
        morePropsItems.push({
          id: 'more-relation',
          label: 'Link relation',
          icon: Link2,
          drillPickerMode: 'relation',
        });
        if (!showTriage) {
          morePropsItems.push({
            id: 'more-duplicate',
            label: 'Mark as duplicate',
            icon: GitMerge,
            drillPickerMode: 'duplicate',
          });
        }
      }

      // Primary properties (all cascading searchable submenus)
      entries.push(
        {
          kind: 'submenu',
          id: 'prop-status',
          label: 'Status',
          icon: CircleDot,
          shortcut: ['S'],
          submenu: {
            type: 'picker',
            pickerMode: 'status',
            targetLabel,
            targetIds: targets,
            projectTargetId: null,
          },
        },
        {
          kind: 'submenu',
          id: 'prop-priority',
          label: 'Priority',
          icon: Signal,
          shortcut: ['P'],
          submenu: {
            type: 'picker',
            pickerMode: 'priority',
            targetLabel,
            targetIds: targets,
            projectTargetId: null,
          },
        },
        {
          kind: 'submenu',
          id: 'prop-due',
          label: 'Due date',
          icon: Calendar,
          shortcut: ['⇧', 'D'],
          submenu: {
            type: 'picker',
            pickerMode: 'dueDate',
            targetLabel,
            targetIds: targets,
            projectTargetId: null,
          },
        },
        {
          kind: 'submenu',
          id: 'prop-labels',
          label: 'Labels',
          icon: Tag,
          shortcut: ['L'],
          submenu: {
            type: 'picker',
            pickerMode: 'labels',
            targetLabel,
            targetIds: targets,
            projectTargetId: null,
          },
        },
        {
          kind: 'submenu',
          id: 'prop-project',
          label: 'Project',
          icon: FolderKanban,
          shortcut: ['⇧', 'P'],
          submenu: {
            type: 'picker',
            pickerMode: 'project',
            targetLabel,
            targetIds: targets,
            projectTargetId: null,
          },
        },
        ...(workspaceStore.domains.length > 1
          ? [
              {
                kind: 'submenu' as const,
                id: 'prop-domain',
                label: 'Move to domain',
                icon: Layers,
                submenu: {
                  type: 'picker' as const,
                  pickerMode: 'domain' as PickerMode & string,
                  targetLabel,
                  targetIds: targets,
                  projectTargetId: null,
                },
              },
            ]
          : []),
        {
          kind: 'submenu',
          id: 'prop-milestone',
          label: 'Milestone',
          icon: Flag,
          shortcut: ['⇧', 'M'],
          submenu: {
            type: 'picker',
            pickerMode: 'milestone',
            targetLabel,
            targetIds: targets,
            projectTargetId: null,
          },
        },
        {
          kind: 'submenu',
          id: 'prop-estimate',
          label: 'Estimate',
          icon: Gauge,
          shortcut: ['⇧', 'E'],
          submenu: {
            type: 'picker',
            pickerMode: 'estimate',
            targetLabel,
            targetIds: targets,
            projectTargetId: null,
          },
        },
        {
          kind: 'submenu',
          id: 'prop-more',
          label: 'More properties',
          icon: MoreHorizontal,
          submenu: {
            type: 'actions',
            title: 'More properties',
            items: morePropsItems,
            targetLabel,
            targetIds: targets,
            projectTargetId: null,
          },
        }
      );

      // Grouped secondary actions
      const canReorder =
        workspaceStore.layoutMode === 'board' ||
        workspaceStore.canManualReorderList;

      if (!isMulti || canReorder) {
        entries.push({ kind: 'separator', id: 'sep-actions' });
      }

      if (!isMulti) {
        entries.push(
          {
            kind: 'submenu',
            id: 'group-copy',
            label: 'Copy',
            icon: Copy,
            submenu: {
              type: 'actions',
              title: 'Copy',
              targetLabel,
              targetIds: targets,
              projectTargetId: null,
              items: [
                {
                  id: 'copy-id',
                  label: 'Copy issue ID',
                  icon: Copy,
                  shortcut: ['⌘', '.'],
                  onSelect: () => {
                    closeAll();
                    workspaceStore.copyIssueId(menu.issueId);
                  },
                },
                {
                  id: 'copy-branch',
                  label: 'Copy git branch',
                  icon: GitBranch,
                  shortcut: ['⌘', '⇧', '.'],
                  onSelect: () => {
                    closeAll();
                    workspaceStore.copyIssueBranch(menu.issueId);
                  },
                },
                {
                  id: 'copy-url',
                  label: 'Copy issue link',
                  icon: Link2,
                  shortcut: ['⌘', '⇧', ','],
                  onSelect: () => {
                    closeAll();
                    workspaceStore.copyIssueUrl(menu.issueId);
                  },
                },
              ],
            },
          },
          {
            kind: 'submenu',
            id: 'group-open',
            label: 'Open',
            icon: ExternalLink,
            submenu: {
              type: 'actions',
              title: 'Open',
              targetLabel,
              targetIds: targets,
              projectTargetId: null,
              items: [
                {
                  id: 'edit-open',
                  label: 'Open issue',
                  icon: Maximize2,
                  shortcut: ['Enter'],
                  onSelect: () => {
                    closeAll();
                    workspaceStore.openIssueDetail(menu.issueId);
                  },
                },
                {
                  id: 'edit-rename',
                  label: 'Rename',
                  icon: Pencil,
                  shortcut: ['R'],
                  onSelect: () => {
                    closeAll();
                    workspaceStore.startInlineRename(menu.issueId);
                  },
                },
                {
                  id: 'edit-sub',
                  label: 'Add sub-issue',
                  icon: GitBranch,
                  shortcut: ['⌘', '⇧', 'O'],
                  onSelect: () => {
                    closeAll();
                    workspaceStore.openIssueDetail(menu.issueId);
                    workspaceStore.triggerDetailAddSubIssue();
                  },
                },
              ],
            },
          },
          {
            kind: 'item',
            id: 'edit-save-template',
            label: 'Save as template',
            icon: FileText,
            onSelect: () => {
              closeAll();
              workspaceStore.saveIssueAsTemplate(menu.issueId);
            },
          }
        );
      }

      if (canReorder) {
        entries.push({
          kind: 'submenu',
          id: 'group-move',
          label: 'Move',
          icon: Move,
          submenu: {
            type: 'actions',
            title: 'Move',
            targetLabel,
            targetIds: targets,
            projectTargetId: null,
            items: [
              {
                id: 'move-up',
                label: 'Move up',
                icon: ArrowUp,
                shortcut: ['⌥', '↑'],
                onSelect: () => {
                  closeAll();
                  workspaceStore.nudgeActiveIssues(-1, false, targets);
                },
              },
              {
                id: 'move-down',
                label: 'Move down',
                icon: ArrowDown,
                shortcut: ['⌥', '↓'],
                onSelect: () => {
                  closeAll();
                  workspaceStore.nudgeActiveIssues(1, false, targets);
                },
              },
              {
                id: 'move-top',
                label: 'Move to top',
                icon: ArrowUpToLine,
                shortcut: ['⌥', '⇧', '↑'],
                onSelect: () => {
                  closeAll();
                  workspaceStore.nudgeActiveIssues(-1, true, targets);
                },
              },
              {
                id: 'move-bottom',
                label: 'Move to bottom',
                icon: ArrowDownToLine,
                shortcut: ['⌥', '⇧', '↓'],
                onSelect: () => {
                  closeAll();
                  workspaceStore.nudgeActiveIssues(1, true, targets);
                },
              },
            ],
          },
        });
      }

      entries.push(
        { kind: 'separator', id: 'sep-danger' },
        {
          kind: 'item',
          id: 'issue-delete',
          label: isMulti ? `Delete ${targets.length} issues` : 'Delete',
          icon: Trash2,
          shortcut: ['⌘', '⌫'],
          danger: true,
          onSelect: () => {
            closeAll();
            workspaceStore.deleteIssues(targets);
          },
        }
      );

      return { ariaLabel: `${targetLabel} context menu`, entries };
    }

    if (menu.kind === 'project') {
      const project = workspaceStore.projectsById.get(menu.projectId);
      if (!project) return null;

      const isProjFav = workspaceStore.isFavorited('project', project.id);
      const entries: MenuEntry[] = [
        {
          kind: 'submenu',
          id: 'proj-status',
          label: 'Status',
          icon: CircleDot,
          shortcut: ['S'],
          submenu: {
            type: 'picker',
            pickerMode: 'projectStatus',
            targetLabel: project.name,
            targetIds: [],
            projectTargetId: project.id,
          },
        },
        {
          kind: 'submenu',
          id: 'proj-priority',
          label: 'Priority',
          icon: Signal,
          shortcut: ['P', 'P'],
          submenu: {
            type: 'picker',
            pickerMode: 'projectPriority',
            targetLabel: project.name,
            targetIds: [],
            projectTargetId: project.id,
          },
        },
        {
          kind: 'submenu',
          id: 'proj-target-date',
          label: 'Target date',
          icon: Calendar,
          shortcut: ['⇧', 'D'],
          submenu: {
            type: 'picker',
            pickerMode: 'projectTargetDate',
            targetLabel: project.name,
            targetIds: [],
            projectTargetId: project.id,
          },
        },
        {
          kind: 'submenu',
          id: 'proj-labels',
          label: 'Labels',
          icon: Tag,
          shortcut: ['L'],
          submenu: {
            type: 'picker',
            pickerMode: 'projectLabels',
            targetLabel: project.name,
            targetIds: [],
            projectTargetId: project.id,
          },
        },
        ...(workspaceStore.domains.length > 1
          ? [
              {
                kind: 'submenu' as const,
                id: 'proj-domain',
                label: 'Move to domain',
                icon: Layers,
                submenu: {
                  type: 'picker' as const,
                  pickerMode: 'projectDomain' as PickerMode & string,
                  targetLabel: project.name,
                  targetIds: [],
                  projectTargetId: project.id,
                },
              },
            ]
          : []),
        { kind: 'separator', id: 'sep-proj-actions' },
        {
          kind: 'submenu',
          id: 'proj-open-group',
          label: 'Open',
          icon: ExternalLink,
          submenu: {
            type: 'actions',
            title: 'Open',
            targetLabel: project.name,
            targetIds: [],
            projectTargetId: project.id,
            items: [
              {
                id: 'proj-open',
                label: 'Open project',
                icon: Maximize2,
                shortcut: ['Enter'],
                onSelect: () => {
                  closeAll();
                  workspaceStore.setView('project', project.id);
                },
              },
              {
                id: 'proj-open-issues',
                label: 'Open project issues',
                icon: List,
                onSelect: () => {
                  closeAll();
                  workspaceStore.setView('project', project.id, {
                    projectTab: 'issues',
                  });
                },
              },
              {
                id: 'proj-rename',
                label: 'Rename',
                icon: Pencil,
                shortcut: ['R'],
                onSelect: () => {
                  const onProjectsView =
                    workspaceStore.activeView === 'projects';
                  closeAll();
                  if (!onProjectsView) {
                    workspaceStore.setView('projects');
                  }
                  workspaceStore.focusProjectRow(project.id);
                  if (onProjectsView) {
                    workspaceStore.triggerProjectRename();
                  } else {
                    window.setTimeout(
                      () => workspaceStore.triggerProjectRename(),
                      0
                    );
                  }
                },
              },
              {
                id: 'proj-save-template',
                label: 'Save as template',
                icon: FileText,
                onSelect: () => {
                  closeAll();
                  workspaceStore.saveProjectAsTemplate(project.id);
                },
              },
            ],
          },
        },
        {
          kind: 'item',
          id: 'proj-favorite',
          label: isProjFav ? 'Remove from Favorites' : 'Favorite',
          icon: Star,
          accent: isProjFav,
          onSelect: () => {
            closeAll();
            workspaceStore.toggleFavorite('project', project.id);
          },
        },
        { kind: 'separator', id: 'sep-proj-danger' },
        {
          kind: 'item',
          id: 'proj-archive',
          label: project.archived ? 'Restore project' : 'Archive project',
          icon: project.archived ? RotateCcw : Archive,
          onSelect: () => {
            closeAll();
            workspaceStore.updateProject(project.id, {
              archived: !project.archived,
            });
          },
        },
        {
          kind: 'item',
          id: 'proj-delete',
          label: 'Delete',
          icon: Trash2,
          danger: true,
          onSelect: () => {
            closeAll();
            workspaceStore.deleteProject(project.id);
          },
        },
      ];

      return { ariaLabel: `${project.name} context menu`, entries };
    }

    const view = workspaceStore.customViews.find((v) => v.id === menu.viewId);
    if (!view) return null;

    const isViewFav = workspaceStore.isFavorited('customView', view.id);
    const entries: MenuEntry[] = [
      {
        kind: 'item',
        id: 'view-open',
        label: 'Open view',
        icon: Maximize2,
        onSelect: () => {
          closeAll();
          workspaceStore.setView('custom', view.id);
        },
      },
      {
        kind: 'item',
        id: 'view-favorite',
        label: isViewFav ? 'Remove from Favorites' : 'Favorite',
        icon: Star,
        accent: isViewFav,
        onSelect: () => {
          closeAll();
          workspaceStore.toggleFavorite('customView', view.id);
        },
      },
      {
        kind: 'item',
        id: 'view-rename',
        label: 'Rename view',
        icon: Pencil,
        onSelect: () => {
          closeAll();
          workspaceStore.startRenameCustomView(view.id);
        },
      },
      {
        kind: 'item',
        id: 'view-duplicate',
        label: 'Duplicate view',
        icon: Copy,
        onSelect: () => {
          closeAll();
          workspaceStore.duplicateCustomView(view.id);
        },
      },
      { kind: 'separator', id: 'sep-view-danger' },
      {
        kind: 'item',
        id: 'view-delete',
        label: 'Delete',
        icon: Trash2,
        danger: true,
        onSelect: () => {
          closeAll();
          workspaceStore.deleteCustomView(view.id);
        },
      },
    ];

    return { ariaLabel: `${view.name} context menu`, entries };
  }, [
    menu,
    closeAll,
    workspaceStore.workflowStates,
    workspaceStore.selectedIds.size,
    workspaceStore.activeView,
    workspaceStore.layoutMode,
    workspaceStore.canManualReorderList,
  ]);

  const actionableItems = useMemo(
    () =>
      built
        ? built.entries.filter(
            (e): e is MenuActionItem | MenuSubmenuEntry =>
              e.kind === 'item' || e.kind === 'submenu'
          )
        : [],
    [built]
  );

  const openSubmenuEntry = useMemo(() => {
    if (!openSubmenuId) return null;
    const found = actionableItems.find(
      (e): e is MenuSubmenuEntry =>
        e.kind === 'submenu' && e.id === openSubmenuId
    );
    return found ?? null;
  }, [actionableItems, openSubmenuId]);

  const targetKey =
    menu?.kind === 'issue'
      ? menu.issueId
      : menu?.kind === 'project'
        ? menu.projectId
        : menu?.viewId;

  useEffect(() => {
    clearHoverTimer();
    setActiveIndex(0);
    setOpenSubmenuId(null);
    setSubFocusActive(false);
    setSubActiveIndex(0);
    setDrillPickerMode(null);
  }, [menu?.x, menu?.y, menu?.kind, targetKey, clearHoverTimer]);

  // Clean up timer on unmount
  useEffect(() => () => clearHoverTimer(), [clearHoverTimer]);

  // Clamp parent menu position within viewport
  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = menu.x;
    let top = menu.y;
    if (left + rect.width > vw - pad) {
      left = Math.max(pad, vw - rect.width - pad);
    }
    if (top + rect.height > vh - pad) {
      top = Math.max(pad, vh - rect.height - pad);
    }
    setPos({ left, top });
  }, [menu, built]);

  const activeSubmenuPickerMode =
    openSubmenuEntry?.submenu.type === 'picker'
      ? openSubmenuEntry.submenu.pickerMode
      : drillPickerMode;

  const submenuWidth = activeSubmenuPickerMode
    ? activeSubmenuPickerMode === 'parent' ||
      activeSubmenuPickerMode === 'relation' ||
      activeSubmenuPickerMode === 'duplicate'
      ? 304
      : 268
    : 220;

  // Position cascading submenu beside trigger row, flipping left/up near edges
  useLayoutEffect(() => {
    if (!openSubmenuEntry || !menuRef.current) return;
    const triggerEl = itemRefs.current.get(openSubmenuEntry.id);
    const parentRect = menuRef.current.getBoundingClientRect();
    const triggerRect = triggerEl?.getBoundingClientRect() ?? parentRect;
    const subRect = submenuRef.current?.getBoundingClientRect();
    const estWidth = subRect?.width || submenuWidth;
    const estHeight = subRect?.height || (activeSubmenuPickerMode ? 320 : 160);
    const pad = 8;
    const gap = 4;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = parentRect.right + gap;
    if (left + estWidth > vw - pad) {
      left = Math.max(pad, parentRect.left - estWidth - gap);
    }

    let top = triggerRect.top - 6;
    if (top + estHeight > vh - pad) {
      top = Math.max(pad, vh - estHeight - pad);
    }

    setSubPos({ left, top });
  }, [openSubmenuEntry, activeSubmenuPickerMode, submenuWidth, pos]);

  const openSubmenuForItem = useCallback(
    (entry: MenuSubmenuEntry, focusInside: boolean) => {
      setOpenSubmenuId(entry.id);
      setDrillPickerMode(null);
      setSubActiveIndex(0);
      setSubFocusActive(focusInside);
    },
    []
  );

  // Track pointer globally for safe diagonal hover corridor
  useEffect(() => {
    if (!menu) return;
    const handleMove = (e: MouseEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMove);
  }, [menu]);

  // Outside dismissal + keyboard navigation
  useEffect(() => {
    if (!menu) return;

    const isInsideAnyMenu = (target: Node | null) => {
      if (!target) return false;
      if (menuRef.current?.contains(target)) return true;
      if (submenuRef.current?.contains(target)) return true;
      return false;
    };

    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!isInsideAnyMenu(target)) {
        closeAll();
        if (e.button === 0 && target) {
          clearPendingDismissClick();
          pendingDismissTarget = target;
          pendingDismissAt = Date.now();
          window.addEventListener('click', handleSuppressedClickAfterDismiss, true);
          pendingDismissTimer = window.setTimeout(() => {
            window.removeEventListener('click', handleSuppressedClickAfterDismiss, true);
            clearPendingDismissClick();
          }, 2000);
        }
      }
    };

    const handleClickOutsideWhileOpen = (e: MouseEvent) => {
      if (!isInsideAnyMenu(e.target as Node | null)) {
        e.preventDefault();
        e.stopPropagation();
        closeAll();
      }
    };

    const handleContextMenuOutside = (e: MouseEvent) => {
      if (!isInsideAnyMenu(e.target as Node | null)) {
        closeAll();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Let embedded submenu inputs handle typing, filtering, Esc, ArrowLeft, Enter, digits
      const target = e.target as HTMLElement | null;
      if (
        target &&
        submenuRef.current?.contains(target) &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }

      // Keyboard navigation when focused inside a static action submenu
      if (
        subFocusActive &&
        openSubmenuEntry &&
        openSubmenuEntry.submenu.type === 'actions' &&
        !drillPickerMode
      ) {
        const subItems = openSubmenuEntry.submenu.items;
        if (e.key === 'Escape' || e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          closeSubmenuOnly();
          return;
        }
        if (e.key === 'ArrowDown' && subItems.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          setSubActiveIndex((prev) => (prev + 1) % subItems.length);
          return;
        }
        if (e.key === 'ArrowUp' && subItems.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          setSubActiveIndex(
            (prev) => (prev - 1 + subItems.length) % subItems.length
          );
          return;
        }
        if (e.key === 'Enter' && subItems.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          const picked = subItems[subActiveIndex];
          if (picked?.drillPickerMode) {
            setDrillPickerMode(picked.drillPickerMode);
          } else {
            picked?.onSelect?.();
          }
          return;
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (openSubmenuEntry) {
          closeSubmenuOnly();
        } else {
          closeAll();
        }
        return;
      }

      if (actionableItems.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setActiveIndex((prev) => (prev + 1) % actionableItems.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setActiveIndex(
          (prev) => (prev - 1 + actionableItems.length) % actionableItems.length
        );
      } else if (e.key === 'ArrowRight') {
        const current = actionableItems[activeIndex];
        if (current?.kind === 'submenu') {
          e.preventDefault();
          e.stopPropagation();
          openSubmenuForItem(current, true);
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const current = actionableItems[activeIndex];
        if (!current) return;
        if (current.kind === 'submenu') {
          openSubmenuForItem(current, true);
        } else {
          current.onSelect();
        }
      }
    };

    window.addEventListener('pointerdown', handlePointerDownOutside, true);
    window.addEventListener('click', handleClickOutsideWhileOpen, true);
    window.addEventListener('contextmenu', handleContextMenuOutside);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDownOutside, true);
      window.removeEventListener('click', handleClickOutsideWhileOpen, true);
      window.removeEventListener('contextmenu', handleContextMenuOutside);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [
    menu,
    actionableItems,
    activeIndex,
    openSubmenuEntry,
    subFocusActive,
    subActiveIndex,
    drillPickerMode,
    closeAll,
    closeSubmenuOnly,
    openSubmenuForItem,
  ]);

  const handleRowHover = (
    e: React.MouseEvent<HTMLButtonElement>,
    entry: MenuActionItem | MenuSubmenuEntry,
    currentIdx: number
  ) => {
    clearHoverTimer();

    const prev = lastPointerRef.current;
    const subRect = submenuRef.current?.getBoundingClientRect();
    const shouldDelay =
      openSubmenuEntry &&
      openSubmenuEntry.id !== entry.id &&
      prev &&
      subRect &&
      isMovingTowardSubmenu(prev.x, prev.y, e.clientX, e.clientY, subRect);

    if (shouldDelay) {
      hoverTimerRef.current = window.setTimeout(() => {
        setActiveIndex(currentIdx);
        setSubFocusActive(false);
        if (entry.kind === 'submenu') {
          openSubmenuForItem(entry, false);
        } else {
          setOpenSubmenuId(null);
          setDrillPickerMode(null);
        }
      }, 240);
      return;
    }

    setActiveIndex(currentIdx);
    setSubFocusActive(false);

    if (entry.kind === 'submenu') {
      if (openSubmenuId === entry.id) return;
      hoverTimerRef.current = window.setTimeout(() => {
        openSubmenuForItem(entry, false);
      }, 65);
    } else if (openSubmenuId) {
      hoverTimerRef.current = window.setTimeout(() => {
        setOpenSubmenuId(null);
        setDrillPickerMode(null);
      }, 110);
    }
  };

  if (!menu || !built) return null;

  let itemCursor = -1;

  return (
    <>
      <div
        ref={menuRef}
        tabIndex={-1}
        role="menu"
        aria-label={built.ariaLabel}
        onContextMenu={(e) => e.preventDefault()}
        style={{ left: pos.left, top: pos.top }}
        className="fixed z-50 w-[236px] max-h-[82vh] overflow-y-auto py-1.5 rounded-[8px] bg-[#151821] border border-white/[0.11] cadence-overlay cadence-overlay-in select-none focus:outline-none"
      >
        {built.entries.map((entry) => {
          if (entry.kind === 'separator') {
            return (
              <div
                key={entry.id}
                role="separator"
                className="my-1 border-t border-white/[0.07]"
              />
            );
          }

          itemCursor++;
          const currentIdx = itemCursor;
          const isOpenSub = entry.kind === 'submenu' && openSubmenuId === entry.id;
          const isActive = (currentIdx === activeIndex && !subFocusActive) || isOpenSub;
          const Icon = entry.icon;
          const isDanger = entry.kind === 'item' && entry.danger;
          const isAccent = entry.kind === 'item' && entry.accent;

          return (
            <button
              key={entry.id}
              ref={(el) => {
                if (el) itemRefs.current.set(entry.id, el);
                else itemRefs.current.delete(entry.id);
              }}
              type="button"
              role="menuitem"
              aria-haspopup={entry.kind === 'submenu' ? 'menu' : undefined}
              aria-expanded={entry.kind === 'submenu' ? isOpenSub : undefined}
              onMouseEnter={(e) => handleRowHover(e, entry, currentIdx)}
              onClick={(e) => {
                e.stopPropagation();
                clearHoverTimer();
                if (entry.kind === 'submenu') {
                  openSubmenuForItem(entry, true);
                } else {
                  entry.onSelect();
                }
              }}
              className={`w-full h-8 px-2.5 flex items-center justify-between gap-2 text-left text-[13px] transition-colors cursor-pointer ${
                isActive
                  ? isDanger
                    ? 'bg-red-500/15 text-red-300'
                    : 'bg-white/[0.08] text-zinc-100'
                  : isDanger
                    ? 'text-red-400/90 hover:bg-red-500/10'
                    : isAccent
                      ? 'text-zinc-100'
                      : 'text-zinc-200'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isDanger
                      ? 'text-red-400'
                      : isActive
                        ? 'text-zinc-100'
                        : 'text-zinc-400'
                  }`}
                />
                <span className="truncate">{entry.label}</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                {entry.shortcut && <PlainShortcut tokens={entry.shortcut} />}
                {entry.kind === 'submenu' && (
                  <ChevronRight className="w-3.5 h-3.5 text-muted shrink-0" />
                )}
              </span>
            </button>
          );
        })}
      </div>

      {openSubmenuEntry && (
        <div
          ref={submenuRef}
          onContextMenu={(e) => e.preventDefault()}
          onMouseEnter={() => clearHoverTimer()}
          style={{ left: subPos.left, top: subPos.top, width: submenuWidth }}
          className="fixed z-[55] rounded-[8px] bg-[#151821] border border-white/[0.11] cadence-overlay cadence-overlay-in select-none overflow-hidden"
        >
          {activeSubmenuPickerMode ? (
            <div>
              {openSubmenuEntry.submenu.type === 'actions' && drillPickerMode && (
                <div className="px-2.5 h-8 border-b border-white/[0.07] flex items-center gap-1.5 bg-[#19191E]">
                  <button
                    type="button"
                    onClick={() => setDrillPickerMode(null)}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{openSubmenuEntry.submenu.title}</span>
                  </button>
                </div>
              )}
              <ContextualPicker
                mode={activeSubmenuPickerMode}
                targetLabel={openSubmenuEntry.submenu.targetLabel}
                targetIds={openSubmenuEntry.submenu.targetIds}
                projectTargetId={openSubmenuEntry.submenu.projectTargetId}
                embedded
                onBack={() => {
                  if (
                    openSubmenuEntry.submenu.type === 'actions' &&
                    drillPickerMode
                  ) {
                    setDrillPickerMode(null);
                    setSubFocusActive(true);
                  } else {
                    closeSubmenuOnly();
                  }
                }}
                onClose={closeAll}
              />
            </div>
          ) : openSubmenuEntry.submenu.type === 'actions' ? (
            <div
              role="menu"
              aria-label={openSubmenuEntry.submenu.title}
              className="py-1.5"
            >
              {openSubmenuEntry.submenu.items.map((sub, idx) => {
                const SubIcon = sub.icon;
                const isSubActive = subFocusActive && idx === subActiveIndex;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    role="menuitem"
                    onMouseEnter={() => {
                      setSubFocusActive(true);
                      setSubActiveIndex(idx);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (sub.drillPickerMode) {
                        setDrillPickerMode(sub.drillPickerMode);
                      } else {
                        sub.onSelect?.();
                      }
                    }}
                    className={`w-full h-8 px-2.5 flex items-center justify-between gap-2 text-left text-[13px] transition-colors cursor-pointer ${
                      isSubActive
                        ? sub.danger
                          ? 'bg-red-500/15 text-red-300'
                          : 'bg-white/[0.08] text-zinc-100'
                        : sub.danger
                          ? 'text-red-400/90 hover:bg-red-500/10'
                          : 'text-zinc-200 hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <SubIcon
                        className={`w-4 h-4 shrink-0 ${
                          sub.danger
                            ? 'text-red-400'
                            : isSubActive
                              ? 'text-zinc-100'
                              : 'text-zinc-400'
                        }`}
                      />
                      <span className="truncate">{sub.label}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {sub.shortcut && <PlainShortcut tokens={sub.shortcut} />}
                      {sub.drillPickerMode && (
                        <ChevronRight className="w-3.5 h-3.5 text-muted shrink-0" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      )}
    </>
  );
});
