export type StatusCategory =
  | 'triage'
  | 'backlog'
  | 'unstarted'
  | 'started'
  | 'completed'
  | 'canceled';

export type StatusMoveOrdering = 'first' | 'last' | 'none';

export type IssueStatus = string;

export interface DomainDef {
  id: string;
  name: string;
  /** Unique uppercase 2-5 char prefix (e.g. ENG, OPS, HIR) */
  key: string;
  color: string;
  icon?: string | null;
  position: number;
  description?: string;
  isDefault?: boolean;
  nextIssueNumber: number;
  updatedAt?: number;
}

export interface WorkflowStateDef {
  id: string;
  name: string;
  color: string;
  category: StatusCategory;
  position: number;
  domainId?: string;
  description?: string;
  isDefault?: boolean;
  hotkey?: string;
  updatedAt?: number;
}

export type IssuePriority = 'urgent' | 'high' | 'medium' | 'low' | 'none';

export type ProjectStatusCategory =
  | 'backlog'
  | 'planned'
  | 'started'
  | 'paused'
  | 'completed'
  | 'canceled';

export type ProjectStatus = string;

export interface ProjectStatusDef {
  id: string;
  name: string;
  color: string;
  category: ProjectStatusCategory;
  position: number;
  description?: string;
  isDefault?: boolean;
  hotkey?: string;
  updatedAt?: number;
}

export type ViewId =
  | 'triage'
  | 'focus'
  | 'active'
  | 'backlog'
  | 'all'
  | 'projects'
  | 'project'
  | 'custom';

export type LayoutMode = 'list' | 'board';

export type GroupByMode = 'status' | 'priority' | 'project' | 'label' | 'domain' | 'none';

export type SortByMode =
  | 'manual'
  | 'priority'
  | 'dueDate'
  | 'updatedAt'
  | 'createdAt'
  | 'title';

export type SortDirection = 'asc' | 'desc';

export type VisibleProperty =
  | 'priority'
  | 'id'
  | 'status'
  | 'labels'
  | 'estimate'
  | 'dueDate'
  | 'project'
  | 'milestone'
  | 'updatedAt'
  | 'subIssues';

export type FilterField = 'status' | 'priority' | 'project' | 'label' | 'domain' | 'dueDate';

export type FilterOperator = 'is' | 'is_not';

export type DueDateFilterValue =
  | 'overdue'
  | 'today'
  | 'upcoming'
  | 'has_date'
  | 'no_date';

export interface FilterRule {
  id: string;
  field: FilterField;
  operator: FilterOperator;
  value: string;
}

export type SubIssueMode = 'nested' | 'flat' | 'hidden';

export type SubIssueSortOrder = 'manual' | 'status' | 'priority' | 'dueDate';

export type RowDensity = 'comfortable' | 'compact';

export interface FavoriteItem {
  kind: 'view' | 'customView' | 'project';
  id: string;
}

export interface QuickCreateDefaults {
  status?: IssueStatus | null;
  priority?: IssuePriority | null;
  projectId?: string | null;
  domainId?: string | null;
  labelId?: string | null;
  focused?: boolean;
}

export interface ViewDisplayConfig {
  layoutMode: LayoutMode;
  groupBy: GroupByMode;
  sortBy: SortByMode;
  sortDirection: SortDirection;
  showCompleted: boolean;
  showTriage?: boolean;
  showEmptyGroups: boolean;
  subIssueMode?: SubIssueMode;
  visibleProperties: VisibleProperty[];
}

export type ProjectGroupByMode =
  | 'none'
  | 'domain'
  | 'status'
  | 'priority'
  | 'health'
  | 'labelGroup';

export type ProjectSortByMode =
  | 'manual'
  | 'status'
  | 'priority'
  | 'targetDate'
  | 'name';

export type ProjectVisibleProperty =
  | 'summary'
  | 'health'
  | 'status'
  | 'priority'
  | 'targetDate'
  | 'milestones'
  | 'issues'
  | 'labels';

export interface ProjectDisplayConfig {
  layoutMode: LayoutMode;
  groupBy: ProjectGroupByMode;
  groupByLabelGroupId: string | null;
  sortBy: ProjectSortByMode;
  sortDirection: SortDirection;
  showArchived: boolean;
  showEmptyGroups: boolean;
  visibleProperties: ProjectVisibleProperty[];
}

export type ProjectFilterField =
  | 'domain'
  | 'status'
  | 'priority'
  | 'health'
  | 'label'
  | 'targetDate'
  | 'milestones'
  | 'archived';

export interface ProjectFilterRule {
  id: string;
  field: ProjectFilterField;
  operator: FilterOperator;
  value: string;
}

export interface SavedProjectView {
  id: string;
  name: string;
  color: string;
  domainId?: string | null;
  filters: ProjectFilterRule[];
  display: ProjectDisplayConfig;
  searchQuery?: string;
  createdAt: number;
}

export interface CreateProjectDefaults {
  domainId?: string | null;
  status?: ProjectStatus;
  priority?: IssuePriority;
  health?: ProjectHealth | null;
  labels?: string[];
  icon?: string | null;
}

export interface CustomView {
  id: string;
  name: string;
  color: string;
  domainId?: string | null;
  filters: FilterRule[];
  display: ViewDisplayConfig;
  createdAt: number;
}

export type PickerMode =
  | 'status'
  | 'priority'
  | 'project'
  | 'milestone'
  | 'labels'
  | 'dueDate'
  | 'estimate'
  | 'parent'
  | 'relation'
  | 'duplicate'
  | 'domain'
  | 'projectDomain'
  | 'projectStatus'
  | 'projectPriority'
  | 'projectTargetDate'
  | 'projectLabels'
  | null;

export type LabelScope = 'issue' | 'project';

export type ProjectHealth = 'on_track' | 'at_risk' | 'off_track';

export interface ProjectUpdate {
  id: string;
  health: ProjectHealth;
  body: string;
  createdAt: number;
}

export interface ProjectResource {
  id: string;
  title: string;
  url: string;
  createdAt: number;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  description?: string;
  targetDate: number | null;
  completed: boolean;
}

export interface Project {
  id: string;
  name: string;
  domainId?: string;
  color: string;
  icon?: string | null;
  description: string;
  overview?: string;
  status: ProjectStatus;
  priority: IssuePriority;
  startDate?: number | null;
  targetDate: number | null;
  health?: ProjectHealth | null;
  labels: string[];
  milestones: ProjectMilestone[];
  updates?: ProjectUpdate[];
  resources?: ProjectResource[];
  archived?: boolean;
  updatedAt?: number;
}

export interface LabelGroupDef {
  id: string;
  name: string;
  scope: LabelScope;
  /** null/undefined = Workspace-shared across all domains */
  domainId?: string | null;
  exclusive: boolean;
}

export interface LabelDef {
  id: string;
  name: string;
  color: string;
  scope: LabelScope;
  /** null/undefined = Workspace-shared across all domains */
  domainId?: string | null;
  groupId?: string | null;
}

export interface IssueNote {
  id: string;
  body: string;
  createdAt: number;
  kind: 'note' | 'activity';
}

export interface IssueData {
  id: string;
  /** Display key decoupled from immutable internal id (e.g. ENG-12, OPS-4) */
  identifier?: string;
  /** Previous display keys retained as aliases after domain moves or key renames */
  previousIdentifiers?: string[];
  domainId?: string;
  number: number;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  projectId: string | null;
  milestoneId: string | null;
  labels: string[];
  parentId: string | null;
  dueDate: number | null;
  estimate: number | null;
  blockingIds: string[];
  blockedByIds: string[];
  duplicateOfId: string | null;
  sortOrder: number;
  focused: boolean;
  notes: IssueNote[];
  createdAt: number;
  updatedAt: number;
}

export interface IssueTemplateSubIssueStub {
  id: string;
  title: string;
  status?: IssueStatus;
  priority?: IssuePriority;
  estimate?: number | null;
}

export interface IssueTemplate {
  id: string;
  name: string;
  domainId?: string | null;
  titlePrefix?: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  projectId: string | null;
  labels: string[];
  estimate: number | null;
  focused?: boolean;
  subIssues: IssueTemplateSubIssueStub[];
  updatedAt: number;
}

export interface ProjectTemplateMilestoneStub {
  id: string;
  title: string;
  description?: string;
}

export interface ProjectTemplateIssueStub {
  id: string;
  title: string;
  description?: string;
  status?: IssueStatus;
  priority?: IssuePriority;
  milestoneIndex?: number | null;
  labels?: string[];
  estimate?: number | null;
}

export interface ProjectTemplate {
  id: string;
  name: string;
  domainId?: string | null;
  color: string;
  icon?: string | null;
  description: string;
  overview: string;
  status: ProjectStatus;
  priority: IssuePriority;
  labels: string[];
  milestones: ProjectTemplateMilestoneStub[];
  starterIssues: ProjectTemplateIssueStub[];
  updatedAt: number;
}

export interface WorkspaceSnapshot {
  version: 1 | 2;
  exportedAt: number;
  domains?: DomainDef[];
  projects: Project[];
  workflowStates?: WorkflowStateDef[];
  projectStatuses?: ProjectStatusDef[];
  labels?: LabelDef[];
  labelGroups?: LabelGroupDef[];
  favorites?: FavoriteItem[];
  customViews?: CustomView[];
  viewConfigs?: Record<string, ViewDisplayConfig>;
  issueTemplates?: IssueTemplate[];
  projectTemplates?: ProjectTemplate[];
  issues: IssueData[];
}

export interface UndoEntry {
  label: string;
  previousIssues: IssueData[];
  createdIds?: string[];
  previousDomains?: DomainDef[];
  previousProjects?: Project[];
  previousWorkflowStates?: WorkflowStateDef[];
  previousProjectStatuses?: ProjectStatusDef[];
  workflowStateDelta?: {
    removed: WorkflowStateDef;
    promotedDefaultId?: string;
    wasDefault?: boolean;
  };
  projectStatusDelta?: {
    removed: ProjectStatusDef;
    promotedDefaultId?: string;
    wasDefault?: boolean;
  };
  previousLabels?: LabelDef[];
  previousLabelGroups?: LabelGroupDef[];
  previousCustomViews?: CustomView[];
  previousAdHocFilters?: FilterRule[];
  previousActiveView?: {
    activeView: ViewId;
    activeProjectId: string | null;
    activeCustomViewId: string | null;
  };
}

export type ContextMenuState =
  | {
      kind: 'issue';
      x: number;
      y: number;
      issueId: string;
    }
  | {
      kind: 'project';
      x: number;
      y: number;
      projectId: string;
    }
  | {
      kind: 'view';
      x: number;
      y: number;
      viewId: string;
    };

export interface ToastNotice {
  id: number;
  message: string;
  canUndo: boolean;
}

export type InputMode = 'keyboard' | 'pointer';

export interface ActionContext {
  activeView: ViewId;
  activeProjectId: string | null;
  activeCustomViewId: string | null;
  activeProjectCursorId: string | null;
  layoutMode: LayoutMode;
  groupBy: GroupByMode;
  sortBy: SortByMode;
  subIssueMode: SubIssueMode;
  rowDensity: RowDensity;
  sidebarCollapsed: boolean;
  inputMode: InputMode;
  editingIssueId: string | null;
  openIssueId: string | null;
  activeIssueId: string | null;
  selectedIds: Set<string>;
  targetIds: string[];
  pickerMode: PickerMode;
  isCommandPaletteOpen: boolean;
  isQuickCreateOpen: boolean;
  isShortcutHelpOpen: boolean;
  isLabelManagerOpen: boolean;
  isStatusManagerOpen: boolean;
  isTemplateManagerOpen: boolean;
  isCreateProjectOpen: boolean;
  isFilterOpen: boolean;
  isDisplayOptionsOpen: boolean;
  isSaveViewOpen: boolean;
  isSyncModalOpen: boolean;
  isContextMenuOpen: boolean;
  canUndo: boolean;
  hasOverlayOpen: boolean;
}

export interface ActionDef {
  id: string;
  label: string;
  category: 'Navigation' | 'Issue' | 'Project' | 'Selection' | 'Workspace';
  keywords?: string[];
  shortcutDisplay?: string[];
  singleKey?: string;
  chord?: [string, string];
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  requiresTarget?: boolean;
  isAvailable?: (ctx: ActionContext) => boolean;
  execute: (ctx: ActionContext) => void;
}
