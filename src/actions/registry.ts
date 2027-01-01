import {
  ActionContext,
  ActionDef,
  GroupByMode,
  LabelScope,
  PickerMode,
  ViewId,
} from '../types/issue';

export interface ActionHandlers {
  setView: (view: ViewId) => void;
  setGroupBy: (groupBy: GroupByMode) => void;
  toggleLayoutMode: () => void;
  openPicker: (mode: Exclude<PickerMode, null>, projectTargetId?: string | null) => void;
  openQuickCreate: () => void;
  openCreateProject: () => void;
  openLabelManager: (scope?: LabelScope) => void;
  openStatusManager: () => void;
  openTemplateManager?: (tab?: 'issue' | 'project') => void;
  openNewIssueFromTemplatePicker?: () => void;
  openNewProjectFromTemplatePicker?: () => void;
  openFilter: () => void;
  openDisplayOptions: () => void;
  openSaveView: () => void;
  toggleCommandPalette: () => void;
  openShortcutHelp: () => void;
  moveCursor: (delta: -1 | 1) => void;
  extendSelection: (delta: -1 | 1) => void;
  toggleSelectActive: () => void;
  selectAllVisible: () => void;
  clearSelection: () => void;
  nudgeIssues: (direction: -1 | 1, extreme?: boolean) => void;
  openActiveIssue: () => void;
  openActiveProject: () => void;
  closeIssueDetail: () => void;
  renameTargetIssue: () => void;
  renameTargetProject: () => void;
  setProjectTab: (tab: 'overview' | 'issues') => void;
  toggleProjectDetailsSidebar: () => void;
  focusDescription: () => void;
  addSubIssue: (parentId: string) => void;
  expandOrCollapseSubIssues: (direction: 'expand' | 'collapse') => void;
  copyIssueId: (id: string) => void;
  copyIssueBranch: (id: string) => void;
  copyIssueUrl: (id: string) => void;
  deleteTargets: (ids: string[]) => void;
  clearDueDate: (ids: string[]) => void;
  acceptTriage: (ids: string[]) => void;
  declineTriage: (ids: string[]) => void;
  toggleFocus: (ids: string[]) => void;
  undo: () => void;
  focusSearch: () => void;
  toggleSidebar: () => void;
  toggleRowDensity: () => void;
  openSyncModal: () => void;
  exportBackup: () => void;
  triggerImportBackup: () => void;
  clearWorkspace: () => void;
  restoreSeedData: () => void;
}

export function buildActionRegistry(h: ActionHandlers): ActionDef[] {
  return [
    // Navigation (Chords)
    {
      id: 'nav:triage',
      label: 'Go to Triage',
      category: 'Navigation',
      keywords: ['inbox', 'triage', 'queue'],
      shortcutDisplay: ['G', 'I'],
      chord: ['g', 'i'],
      execute: () => h.setView('triage'),
    },
    {
      id: 'nav:active',
      label: 'Go to Issues',
      category: 'Navigation',
      keywords: ['issues', 'active', 'todo', 'progress'],
      shortcutDisplay: ['G', 'E'],
      chord: ['g', 'e'],
      execute: () => h.setView('active'),
    },
    {
      id: 'nav:backlog',
      label: 'Go to Backlog',
      category: 'Navigation',
      keywords: ['backlog', 'later'],
      shortcutDisplay: ['G', 'B'],
      chord: ['g', 'b'],
      execute: () => h.setView('backlog'),
    },
    {
      id: 'nav:projects',
      label: 'Go to Projects',
      category: 'Navigation',
      keywords: ['projects', 'roadmap', 'milestones'],
      shortcutDisplay: ['G', 'P'],
      chord: ['g', 'p'],
      execute: () => h.setView('projects'),
    },
    {
      id: 'nav:all',
      label: 'Go to All Issues',
      category: 'Navigation',
      keywords: ['all', 'everything'],
      shortcutDisplay: ['Alt', '3'],
      execute: () => h.setView('all'),
    },

    // Issue Mutations
    {
      id: 'issue:create',
      label: 'Create new issue',
      category: 'Issue',
      keywords: ['new', 'add', 'task'],
      shortcutDisplay: ['C'],
      singleKey: 'c',
      execute: () => h.openQuickCreate(),
    },
    {
      id: 'issue:rename',
      label: 'Rename issue title',
      category: 'Issue',
      keywords: ['rename', 'title', 'edit', 'inline'],
      shortcutDisplay: ['R'],
      singleKey: 'r',
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' &&
        Boolean(ctx.openIssueId || ctx.activeIssueId),
      execute: () => h.renameTargetIssue(),
    },
    {
      id: 'issue:edit_description',
      label: 'Edit issue description',
      category: 'Issue',
      keywords: ['description', 'body', 'markdown', 'write'],
      shortcutDisplay: ['E'],
      singleKey: 'e',
      isAvailable: (ctx) => Boolean(ctx.openIssueId),
      execute: () => h.focusDescription(),
    },
    {
      id: 'issue:add_sub_issue',
      label: 'Add sub-issue',
      category: 'Issue',
      keywords: ['child', 'sub-issue', 'subtask', 'split'],
      shortcutDisplay: ['⌘', '⇧', 'O'],
      singleKey: 'o',
      metaKey: true,
      shiftKey: true,
      requiresTarget: true,
      isAvailable: (ctx) =>
        Boolean(ctx.openIssueId) ||
        (ctx.activeView !== 'projects' && ctx.targetIds.length === 1),
      execute: (ctx) => {
        const id = ctx.openIssueId ?? ctx.targetIds[0];
        if (id) h.addSubIssue(id);
      },
    },
    {
      id: 'issue:parent',
      label: 'Set parent issue',
      category: 'Issue',
      keywords: ['parent', 'sub-issue', 'nest', 'hierarchy', 'detach'],
      shortcutDisplay: ['⌘', '⇧', 'U'],
      singleKey: 'u',
      metaKey: true,
      shiftKey: true,
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length > 0,
      execute: () => h.openPicker('parent'),
    },
    {
      id: 'issue:status',
      label: 'Change status',
      category: 'Issue',
      keywords: ['state', 'workflow', 'done', 'progress', 'todo'],
      shortcutDisplay: ['S'],
      singleKey: 's',
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length > 0,
      execute: () => h.openPicker('status'),
    },
    {
      id: 'issue:priority',
      label: 'Set priority',
      category: 'Issue',
      keywords: ['urgent', 'high', 'medium', 'low'],
      shortcutDisplay: ['P'],
      singleKey: 'p',
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length > 0,
      execute: () => h.openPicker('priority'),
    },
    {
      id: 'issue:project',
      label: 'Move to project',
      category: 'Issue',
      keywords: ['project', 'area'],
      shortcutDisplay: ['⇧', 'P'],
      singleKey: 'p',
      shiftKey: true,
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length > 0,
      execute: () => h.openPicker('project'),
    },
    {
      id: 'issue:domain',
      label: 'Move to domain',
      category: 'Issue',
      keywords: ['domain', 'workspace', 'scope', 'move'],
      shortcutDisplay: [],
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length > 0,
      execute: () => h.openPicker('domain'),
    },
    {
      id: 'issue:milestone',
      label: 'Set project milestone',
      category: 'Issue',
      keywords: ['milestone', 'checkpoint', 'project'],
      shortcutDisplay: ['⇧', 'M'],
      singleKey: 'm',
      shiftKey: true,
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length > 0,
      execute: () => h.openPicker('milestone'),
    },
    {
      id: 'issue:due_date',
      label: 'Set due date',
      category: 'Issue',
      keywords: ['deadline', 'due', 'date', 'calendar'],
      shortcutDisplay: ['⇧', 'D'],
      singleKey: 'd',
      shiftKey: true,
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length > 0,
      execute: () => h.openPicker('dueDate'),
    },
    {
      id: 'issue:due_date_clear',
      label: 'Remove due date',
      category: 'Issue',
      keywords: ['clear', 'deadline', 'due', 'date'],
      shortcutDisplay: ['⌘', '⇧', 'D'],
      singleKey: 'd',
      metaKey: true,
      shiftKey: true,
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length > 0,
      execute: (ctx) => h.clearDueDate(ctx.targetIds),
    },
    {
      id: 'issue:estimate',
      label: 'Set estimate points',
      category: 'Issue',
      keywords: ['estimate', 'points', 'effort', 'size'],
      shortcutDisplay: ['⇧', 'E'],
      singleKey: 'e',
      shiftKey: true,
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length > 0,
      execute: () => h.openPicker('estimate'),
    },
    {
      id: 'issue:labels',
      label: 'Edit labels',
      category: 'Issue',
      keywords: ['tag', 'label', 'bug', 'feature'],
      shortcutDisplay: ['L'],
      singleKey: 'l',
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length > 0,
      execute: () => h.openPicker('labels'),
    },
    {
      id: 'issue:relation',
      label: 'Link blocking / blocked by issue',
      category: 'Issue',
      keywords: ['relation', 'block', 'blocked', 'dependency', 'link'],
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length === 1,
      execute: () => h.openPicker('relation'),
    },
    {
      id: 'issue:duplicate',
      label: 'Mark as duplicate & merge',
      category: 'Issue',
      keywords: ['duplicate', 'merge', 'triage', 'canonical'],
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length === 1,
      execute: () => h.openPicker('duplicate'),
    },
    {
      id: 'issue:copy_id',
      label: 'Copy issue ID',
      category: 'Issue',
      keywords: ['copy', 'id', 'clipboard'],
      shortcutDisplay: ['⌘', '.'],
      singleKey: '.',
      metaKey: true,
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.openIssueId !== null ||
        (ctx.activeView !== 'projects' && ctx.targetIds.length === 1),
      execute: (ctx) => {
        const id = ctx.openIssueId ?? ctx.targetIds[0];
        if (id) h.copyIssueId(id);
      },
    },
    {
      id: 'issue:copy_branch',
      label: 'Copy git branch name',
      category: 'Issue',
      keywords: ['copy', 'git', 'branch', 'slug', 'clipboard'],
      shortcutDisplay: ['⌘', '⇧', '.'],
      singleKey: '.',
      metaKey: true,
      shiftKey: true,
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.openIssueId !== null ||
        (ctx.activeView !== 'projects' && ctx.targetIds.length === 1),
      execute: (ctx) => {
        const id = ctx.openIssueId ?? ctx.targetIds[0];
        if (id) h.copyIssueBranch(id);
      },
    },
    {
      id: 'issue:copy_url',
      label: 'Copy issue link',
      category: 'Issue',
      keywords: ['copy', 'url', 'link', 'permalink', 'clipboard'],
      shortcutDisplay: ['⌘', '⇧', ','],
      singleKey: ',',
      metaKey: true,
      shiftKey: true,
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.openIssueId !== null ||
        (ctx.activeView !== 'projects' && ctx.targetIds.length === 1),
      execute: (ctx) => {
        const id = ctx.openIssueId ?? ctx.targetIds[0];
        if (id) h.copyIssueUrl(id);
      },
    },
    {
      id: 'issue:delete',
      label: 'Delete issue',
      category: 'Issue',
      keywords: ['delete', 'remove', 'trash'],
      shortcutDisplay: ['⌘', '⌫'],
      singleKey: 'backspace',
      metaKey: true,
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' && ctx.targetIds.length > 0,
      execute: (ctx) => h.deleteTargets(ctx.targetIds),
    },
    {
      id: 'triage:accept',
      label: 'Accept from Triage (move to default status)',
      category: 'Issue',
      keywords: ['approve', 'triage', 'todo', 'accept', 'default'],
      shortcutDisplay: ['1'],
      singleKey: '1',
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView === 'triage' && ctx.targetIds.length > 0,
      execute: (ctx) => h.acceptTriage(ctx.targetIds),
    },
    {
      id: 'triage:decline',
      label: 'Decline from Triage (mark Canceled)',
      category: 'Issue',
      keywords: ['reject', 'close', 'cancel', 'triage'],
      shortcutDisplay: ['D'],
      singleKey: 'd',
      requiresTarget: true,
      isAvailable: (ctx) =>
        ctx.activeView === 'triage' && ctx.targetIds.length > 0,
      execute: (ctx) => h.declineTriage(ctx.targetIds),
    },

    // Project View Actions
    {
      id: 'project:create',
      label: 'Create new project',
      category: 'Project',
      keywords: ['new', 'project', 'create'],
      execute: () => h.openCreateProject(),
    },
    {
      id: 'project:open',
      label: 'Open focused project',
      category: 'Project',
      shortcutDisplay: ['Enter'],
      singleKey: 'enter',
      isAvailable: (ctx) =>
        ctx.activeView === 'projects' &&
        !ctx.openIssueId &&
        ctx.activeProjectCursorId !== null,
      execute: () => h.openActiveProject(),
    },
    {
      id: 'project:rename',
      label: 'Rename project',
      category: 'Project',
      shortcutDisplay: ['R'],
      singleKey: 'r',
      isAvailable: (ctx) =>
        ctx.activeView === 'projects' &&
        !ctx.openIssueId &&
        ctx.activeProjectCursorId !== null,
      execute: () => h.renameTargetProject(),
    },
    {
      id: 'project:status',
      label: 'Set project status',
      category: 'Project',
      shortcutDisplay: ['S'],
      singleKey: 's',
      isAvailable: (ctx) =>
        ctx.activeView === 'projects' &&
        !ctx.openIssueId &&
        ctx.activeProjectCursorId !== null,
      execute: (ctx) => h.openPicker('projectStatus', ctx.activeProjectCursorId),
    },
    {
      id: 'project:priority',
      label: 'Set project priority',
      category: 'Project',
      shortcutDisplay: ['P', 'P'],
      chord: ['p', 'p'],
      isAvailable: (ctx) =>
        ctx.activeView === 'projects' &&
        !ctx.openIssueId &&
        ctx.activeProjectCursorId !== null,
      execute: (ctx) => h.openPicker('projectPriority', ctx.activeProjectCursorId),
    },
    {
      id: 'project:target_date',
      label: 'Set project target date',
      category: 'Project',
      shortcutDisplay: ['⇧', 'D'],
      singleKey: 'd',
      shiftKey: true,
      isAvailable: (ctx) =>
        ctx.activeView === 'projects' &&
        !ctx.openIssueId &&
        ctx.activeProjectCursorId !== null,
      execute: (ctx) => h.openPicker('projectTargetDate', ctx.activeProjectCursorId),
    },
    {
      id: 'project:labels',
      label: 'Edit project labels',
      category: 'Project',
      keywords: ['project', 'label', 'tag'],
      shortcutDisplay: ['L'],
      singleKey: 'l',
      isAvailable: (ctx) =>
        !ctx.openIssueId &&
        ((ctx.activeView === 'projects' && ctx.activeProjectCursorId !== null) ||
          (ctx.activeView === 'project' &&
            ctx.activeProjectId !== null &&
            ctx.targetIds.length === 0)),
      execute: (ctx) =>
        h.openPicker(
          'projectLabels',
          ctx.activeView === 'projects'
            ? ctx.activeProjectCursorId
            : ctx.activeProjectId
        ),
    },
    {
      id: 'project:tab_overview',
      label: 'Open project overview',
      category: 'Project',
      keywords: ['overview', 'spec', 'health', 'updates', 'milestones'],
      isAvailable: (ctx) => ctx.activeView === 'project' && !ctx.openIssueId,
      execute: () => h.setProjectTab('overview'),
    },
    {
      id: 'project:tab_issues',
      label: 'Open project issues',
      category: 'Project',
      keywords: ['issues', 'list', 'board'],
      isAvailable: (ctx) => ctx.activeView === 'project' && !ctx.openIssueId,
      execute: () => h.setProjectTab('issues'),
    },
    {
      id: 'project:toggle_details',
      label: 'Toggle details sidebar',
      category: 'Project',
      keywords: ['details', 'inspector', 'sidebar', 'properties', 'resources', 'summary'],
      shortcutDisplay: ['⌘', 'I'],
      singleKey: 'i',
      metaKey: true,
      isAvailable: (ctx) => !ctx.openIssueId,
      execute: () => h.toggleProjectDetailsSidebar(),
    },

    // Selection & Cursor
    {
      id: 'cursor:next',
      label: 'Move cursor down',
      category: 'Selection',
      shortcutDisplay: ['J'],
      singleKey: 'j',
      execute: () => h.moveCursor(1),
    },
    {
      id: 'cursor:prev',
      label: 'Move cursor up',
      category: 'Selection',
      shortcutDisplay: ['K'],
      singleKey: 'k',
      execute: () => h.moveCursor(-1),
    },
    {
      id: 'selection:extend_next',
      label: 'Extend selection down',
      category: 'Selection',
      shortcutDisplay: ['⇧', 'J'],
      singleKey: 'j',
      shiftKey: true,
      isAvailable: (ctx) => ctx.activeView !== 'projects' && !ctx.openIssueId,
      execute: () => h.extendSelection(1),
    },
    {
      id: 'selection:extend_prev',
      label: 'Extend selection up',
      category: 'Selection',
      shortcutDisplay: ['⇧', 'K'],
      singleKey: 'k',
      shiftKey: true,
      isAvailable: (ctx) => ctx.activeView !== 'projects' && !ctx.openIssueId,
      execute: () => h.extendSelection(-1),
    },
    {
      id: 'selection:toggle',
      label: 'Toggle issue selection',
      category: 'Selection',
      shortcutDisplay: ['X'],
      singleKey: 'x',
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' &&
        !ctx.openIssueId &&
        ctx.activeIssueId !== null,
      execute: () => h.toggleSelectActive(),
    },
    {
      id: 'selection:all',
      label: 'Select all visible issues',
      category: 'Selection',
      keywords: ['select', 'all', 'bulk'],
      shortcutDisplay: ['⌘', 'A'],
      singleKey: 'a',
      metaKey: true,
      isAvailable: (ctx) => ctx.activeView !== 'projects' && !ctx.openIssueId,
      execute: () => h.selectAllVisible(),
    },
    {
      id: 'selection:clear',
      label: 'Clear selection',
      category: 'Selection',
      keywords: ['deselect', 'uncheck'],
      isAvailable: (ctx) => ctx.selectedIds.size > 0,
      execute: () => h.clearSelection(),
    },
    {
      id: 'reorder:up',
      label: 'Move issue up',
      category: 'Selection',
      keywords: ['reorder', 'manual', 'sort', 'up'],
      shortcutDisplay: ['⌥', '↑'],
      singleKey: 'arrowup',
      altKey: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' &&
        !ctx.openIssueId &&
        (ctx.activeIssueId !== null || ctx.selectedIds.size > 0),
      execute: () => h.nudgeIssues(-1, false),
    },
    {
      id: 'reorder:down',
      label: 'Move issue down',
      category: 'Selection',
      keywords: ['reorder', 'manual', 'sort', 'down'],
      shortcutDisplay: ['⌥', '↓'],
      singleKey: 'arrowdown',
      altKey: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' &&
        !ctx.openIssueId &&
        (ctx.activeIssueId !== null || ctx.selectedIds.size > 0),
      execute: () => h.nudgeIssues(1, false),
    },
    {
      id: 'reorder:top',
      label: 'Move issue to top',
      category: 'Selection',
      keywords: ['reorder', 'manual', 'top', 'first'],
      shortcutDisplay: ['⌥', '⇧', '↑'],
      singleKey: 'arrowup',
      altKey: true,
      shiftKey: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' &&
        !ctx.openIssueId &&
        (ctx.activeIssueId !== null || ctx.selectedIds.size > 0),
      execute: () => h.nudgeIssues(-1, true),
    },
    {
      id: 'reorder:bottom',
      label: 'Move issue to bottom',
      category: 'Selection',
      keywords: ['reorder', 'manual', 'bottom', 'last'],
      shortcutDisplay: ['⌥', '⇧', '↓'],
      singleKey: 'arrowdown',
      altKey: true,
      shiftKey: true,
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' &&
        !ctx.openIssueId &&
        (ctx.activeIssueId !== null || ctx.selectedIds.size > 0),
      execute: () => h.nudgeIssues(1, true),
    },
    {
      id: 'subissue:expand',
      label: 'Expand sub-issues',
      category: 'Selection',
      keywords: ['expand', 'unfold', 'children', 'sub-issues'],
      shortcutDisplay: ['→'],
      singleKey: 'arrowright',
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' &&
        ctx.layoutMode === 'list' &&
        ctx.subIssueMode === 'nested' &&
        !ctx.openIssueId &&
        ctx.activeIssueId !== null,
      execute: () => h.expandOrCollapseSubIssues('expand'),
    },
    {
      id: 'subissue:collapse',
      label: 'Collapse sub-issues',
      category: 'Selection',
      keywords: ['collapse', 'fold', 'children', 'sub-issues'],
      shortcutDisplay: ['←'],
      singleKey: 'arrowleft',
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' &&
        ctx.layoutMode === 'list' &&
        ctx.subIssueMode === 'nested' &&
        !ctx.openIssueId &&
        ctx.activeIssueId !== null,
      execute: () => h.expandOrCollapseSubIssues('collapse'),
    },
    {
      id: 'issue:open',
      label: 'Open focused issue',
      category: 'Selection',
      shortcutDisplay: ['Enter'],
      singleKey: 'enter',
      isAvailable: (ctx) =>
        ctx.activeView !== 'projects' &&
        !ctx.openIssueId &&
        ctx.activeIssueId !== null,
      execute: () => h.openActiveIssue(),
    },

    // Workspace & Local Portability
    {
      id: 'filter:open',
      label: 'Open filter builder',
      category: 'Workspace',
      keywords: ['filter', 'rules', 'status', 'priority', 'due', 'query'],
      shortcutDisplay: ['F'],
      singleKey: 'f',
      isAvailable: (ctx) => !ctx.openIssueId,
      execute: () => h.openFilter(),
    },
    {
      id: 'display:options',
      label: 'Display options',
      category: 'Workspace',
      keywords: ['view', 'sort', 'group', 'layout', 'properties', 'completed'],
      shortcutDisplay: ['⇧', 'V'],
      singleKey: 'v',
      shiftKey: true,
      isAvailable: (ctx) => !ctx.openIssueId,
      execute: () => h.openDisplayOptions(),
    },
    {
      id: 'view:save',
      label: 'Save current view',
      category: 'Workspace',
      keywords: ['custom', 'view', 'save', 'bookmark', 'filter'],
      isAvailable: (ctx) => !ctx.openIssueId,
      execute: () => h.openSaveView(),
    },
    {
      id: 'layout:toggle',
      label: 'Toggle List / Board view',
      category: 'Workspace',
      keywords: ['kanban', 'board', 'list', 'view'],
      shortcutDisplay: ['⌘', 'B'],
      singleKey: 'b',
      metaKey: true,
      isAvailable: (ctx) => !ctx.openIssueId,
      execute: () => h.toggleLayoutMode(),
    },
    {
      id: 'labels:manage',
      label: 'Manage custom labels',
      category: 'Workspace',
      keywords: ['label', 'tags', 'color', 'create', 'delete'],
      execute: () => h.openLabelManager(),
    },
    {
      id: 'statuses:manage',
      label: 'Manage issue statuses',
      category: 'Workspace',
      keywords: ['status', 'workflow', 'pipeline', 'states', 'ordering'],
      execute: () => h.openStatusManager(),
    },
    {
      id: 'template:manage',
      label: 'Manage templates',
      category: 'Workspace',
      keywords: ['template', 'templates', 'blueprint', 'spec', 'issue', 'project'],
      execute: () => h.openTemplateManager?.('issue'),
    },
    {
      id: 'template:new_issue',
      label: 'New issue from template...',
      category: 'Issue',
      keywords: ['template', 'new', 'create', 'bug', 'feature', 'spec'],
      execute: () => h.openNewIssueFromTemplatePicker?.(),
    },
    {
      id: 'template:new_project',
      label: 'New project from template...',
      category: 'Project',
      keywords: ['template', 'new', 'create', 'launch', 'project', 'milestone'],
      execute: () => h.openNewProjectFromTemplatePicker?.(),
    },
    {
      id: 'history:undo',
      label: 'Undo last change',
      category: 'Workspace',
      keywords: ['revert', 'rollback'],
      shortcutDisplay: ['Z'],
      singleKey: 'z',
      isAvailable: (ctx) => ctx.canUndo,
      execute: () => h.undo(),
    },
    {
      id: 'search:focus',
      label: 'Focus quick search',
      category: 'Workspace',
      keywords: ['search', 'find'],
      shortcutDisplay: ['/'],
      singleKey: '/',
      isAvailable: (ctx) => !ctx.openIssueId,
      execute: () => h.focusSearch(),
    },
    {
      id: 'command:palette',
      label: 'Open command menu',
      category: 'Workspace',
      shortcutDisplay: ['⌘', 'K'],
      singleKey: 'k',
      metaKey: true,
      execute: () => h.toggleCommandPalette(),
    },
    {
      id: 'help:shortcuts',
      label: 'Keyboard shortcuts',
      category: 'Workspace',
      keywords: ['keys', 'help', 'bindings'],
      shortcutDisplay: ['?'],
      singleKey: '?',
      execute: () => h.openShortcutHelp(),
    },
    {
      id: 'group:status',
      label: 'Group issues by status',
      category: 'Workspace',
      keywords: ['layout', 'group'],
      execute: () => h.setGroupBy('status'),
    },
    {
      id: 'group:priority',
      label: 'Group issues by priority',
      category: 'Workspace',
      keywords: ['layout', 'group'],
      execute: () => h.setGroupBy('priority'),
    },
    {
      id: 'group:project',
      label: 'Group issues by project',
      category: 'Workspace',
      keywords: ['layout', 'group'],
      execute: () => h.setGroupBy('project'),
    },
    {
      id: 'group:label',
      label: 'Group issues by label',
      category: 'Workspace',
      keywords: ['layout', 'group', 'label'],
      execute: () => h.setGroupBy('label'),
    },
    {
      id: 'group:none',
      label: 'Ungroup issues (flat list)',
      category: 'Workspace',
      keywords: ['layout', 'flat'],
      execute: () => h.setGroupBy('none'),
    },
    {
      id: 'workspace:toggle_sidebar',
      label: 'Toggle sidebar rail',
      category: 'Workspace',
      keywords: ['sidebar', 'collapse', 'rail', 'panel', 'focus'],
      shortcutDisplay: ['⌘', '\\'],
      singleKey: '\\',
      metaKey: true,
      execute: () => h.toggleSidebar(),
    },
    {
      id: 'workspace:toggle_density',
      label: 'Toggle row density (Compact / Comfortable)',
      category: 'Workspace',
      keywords: ['density', 'compact', 'comfortable', 'height', 'rows'],
      execute: () => h.toggleRowDensity(),
    },
    {
      id: 'workspace:sync',
      label: 'Local Folder Sync & E2EE Vault',
      category: 'Workspace',
      keywords: ['sync', 'git', 'folder', 'markdown', 'vault', 'encrypt', 'e2ee'],
      execute: () => h.openSyncModal(),
    },
    {
      id: 'workspace:export',
      label: 'Export workspace JSON backup',
      category: 'Workspace',
      keywords: ['backup', 'download', 'save', 'json'],
      execute: () => h.exportBackup(),
    },
    {
      id: 'workspace:import',
      label: 'Import workspace JSON backup',
      category: 'Workspace',
      keywords: ['restore', 'upload', 'json'],
      execute: () => h.triggerImportBackup(),
    },
    {
      id: 'workspace:clear',
      label: 'Start fresh (clear all issues)',
      category: 'Workspace',
      keywords: ['empty', 'wipe', 'clean', 'solo'],
      execute: () => h.clearWorkspace(),
    },
    {
      id: 'workspace:reset',
      label: 'Load 1,000 sample issues',
      category: 'Workspace',
      keywords: ['seed', 'demo', 'sample'],
      execute: () => h.restoreSeedData(),
    },
  ];
}

export function getShortcutTokens(
  actions: ActionDef[],
  actionId: string
): string[] | undefined {
  return actions.find((a) => a.id === actionId)?.shortcutDisplay;
}

export function formatTargetLabel(ctx: ActionContext): string {
  if (ctx.selectedIds.size > 1) {
    return `${ctx.selectedIds.size} selected issues`;
  }
  if (ctx.targetIds.length === 1) {
    return ctx.targetIds[0];
  }
  return 'issue';
}
