import { makeAutoObservable, observable, runInAction, toJS } from 'mobx';
import {
  ALL_DEFAULT_LABELS,
  createDefaultProjectDisplay,
  createDefaultViewDisplay,
  DEFAULT_DOMAIN_ID,
  DEFAULT_DOMAINS,
  DEFAULT_ISSUE_TEMPLATES,
  DEFAULT_LABEL_GROUPS,
  DEFAULT_PROJECT_STATUSES,
  DEFAULT_PROJECT_TEMPLATES,
  DEFAULT_PROJECTS,
  DEFAULT_WORKFLOW_STATES,
  generateSeedIssues,
  PRIORITY_META,
  PROJECT_HEALTH_META,
  PROJECT_STATUS_CATEGORY_META,
  PROJECT_STATUS_CATEGORY_ORDER,
  PROJECT_STATUS_META,
  STATUS_BOARD_CATEGORY_ORDER,
  STATUS_CATEGORY_META,
  STATUS_CATEGORY_ORDER,
  STATUS_DISPLAY_CATEGORY_ORDER,
  STATUS_META,
} from '../data/seed';
import {
  getFallbackProjectIcon,
  pickRandomDefaultProjectIcon,
} from '../utils/projectIcons';
import {
  ActionContext,
  ContextMenuState,
  CreateProjectDefaults,
  CustomView,
  DomainDef,
  FavoriteItem,
  FilterField,
  FilterRule,
  GroupByMode,
  InputMode,
  IssueData,
  IssuePriority,
  IssueStatus,
  IssueTemplate,
  LabelDef,
  LabelGroupDef,
  LabelScope,
  LayoutMode,
  PickerMode,
  Project,
  ProjectDisplayConfig,
  ProjectFilterField,
  ProjectFilterRule,
  ProjectHealth,
  ProjectMilestone,
  ProjectResource,
  ProjectStatus,
  ProjectStatusCategory,
  ProjectStatusDef,
  ProjectTemplate,
  ProjectUpdate,
  ProjectVisibleProperty,
  QuickCreateDefaults,
  RowDensity,
  SavedProjectView,
  StatusCategory,
  StatusMoveOrdering,
  SubIssueMode,
  SubIssueSortOrder,
  ToastNotice,
  UndoEntry,
  ViewDisplayConfig,
  ViewId,
  VisibleProperty,
  WorkflowStateDef,
  WorkspaceSnapshot,
} from '../types/issue';
import {
  createSyncChannel,
  deleteIssuesBatch,
  loadMetaValue,
  loadOrSeedWorkspace,
  normalizeFavorites,
  normalizeIssueData,
  normalizeIssueTemplate,
  normalizeLabel,
  normalizeLabelGroup,
  normalizeProject,
  normalizeProjectTemplate,
  normalizeViewDisplay,
  normalizeWorkflowState,
  persistCustomViews,
  persistDomains,
  persistFavorites,
  persistIssuesBatch,
  persistIssueTemplates,
  persistLabelGroups,
  persistLabels,
  persistProjects,
  persistProjectStatuses,
  persistProjectTemplates,
  persistViewConfigs,
  persistWorkflowStates,
  replaceWorkspaceDatabase,
  saveMetaValue,
  SyncMessage,
  TAB_SENDER_ID,
  validateWorkspaceSnapshot,
} from './db';
import {
  createWorkflowStatesForDomain,
  isLabelVisibleInDomain,
  isProjectTerminalCategory,
  isValidDomainKey,
  normalizeDomain,
  normalizeDomainKey,
  normalizeProjectStatus,
  pickStateForCategory,
  renameIdentifierPrefix,
  resolveDomainList,
  resolveProjectStatusList,
  sanitizeLabelIdsForDomain,
  sortProjectStatusesByCategory,
  toSlugId,
} from './storeHelpers';
import {
  decryptWorkspaceVault,
  encryptWorkspaceVault,
  mergeWorkspaceSnapshots,
  pickSyncDirectory,
  pullWorkspaceFromDirectory,
  pushWorkspaceToDirectory,
  SyncDirectoryHandle,
  verifyDirectoryPermission,
} from './syncEngine';

const PRIORITY_ORDER: IssuePriority[] = ['urgent', 'high', 'medium', 'low', 'none'];

const FALLBACK_CATEGORY_BY_ID: Record<string, StatusCategory> = {
  triage: 'triage',
  backlog: 'backlog',
  todo: 'unstarted',
  in_progress: 'started',
  done: 'completed',
  canceled: 'canceled',
};

const FALLBACK_DEFAULT_STATES_BY_ID = new Map<string, WorkflowStateDef>(
  DEFAULT_WORKFLOW_STATES.map((s) => [s.id, s])
);

function inferFallbackCategory(status: string): StatusCategory {
  return FALLBACK_CATEGORY_BY_ID[status] ?? 'unstarted';
}

const DAY_MS = 24 * 3600 * 1000;

export function formatShortDate(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export function formatDueDateLabel(ts: number): string {
  const now = new Date();
  if (isSameCalendarDay(ts, now)) return 'Today';
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (isSameCalendarDay(ts, tomorrow)) return 'Tomorrow';
  return formatShortDate(ts);
}

export function getDueState(
  dueDate: number | null,
  statusOrCategory: IssueStatus | StatusCategory
): 'overdue' | 'soon' | 'upcoming' | null {
  if (
    dueDate === null ||
    statusOrCategory === 'completed' ||
    statusOrCategory === 'done' ||
    statusOrCategory === 'canceled'
  ) {
    return null;
  }
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  // Linear parity: Today AND Overdue highlight in Red ('overdue'); 1-3 days out highlight in Amber ('soon')
  if (dueDate < startOfToday || isSameCalendarDay(dueDate, now)) return 'overdue';
  if (dueDate - startOfToday <= 3 * DAY_MS) return 'soon';
  return 'upcoming';
}

function isSameCalendarDay(ts: number, ref: Date): boolean {
  const d = new Date(ts);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

function matchesSingleRule(issue: IssueModel, rule: FilterRule): boolean {
  let rawMatch = false;
  switch (rule.field) {
    case 'status':
      rawMatch = issue.status === rule.value;
      break;
    case 'priority':
      rawMatch = issue.priority === rule.value;
      break;
    case 'project':
      rawMatch = (issue.projectId ?? 'none') === rule.value;
      break;
    case 'label':
      rawMatch =
        rule.value === 'none'
          ? issue.labels.length === 0
          : issue.labels.includes(rule.value);
      break;
    case 'domain':
      rawMatch = issue.domainId === rule.value;
      break;
    case 'dueDate': {
      const now = new Date();
      switch (rule.value) {
        case 'overdue':
          rawMatch = issue.dueState === 'overdue';
          break;
        case 'today':
          rawMatch = issue.dueDate !== null && isSameCalendarDay(issue.dueDate, now);
          break;
        case 'upcoming':
          rawMatch = issue.dueDate !== null && issue.dueState !== 'overdue';
          break;
        case 'has_date':
          rawMatch = issue.dueDate !== null;
          break;
        case 'no_date':
          rawMatch = issue.dueDate === null;
          break;
      }
      break;
    }
  }
  return rule.operator === 'is' ? rawMatch : !rawMatch;
}

export interface HierarchicalListItem {
  issue: IssueModel;
  depth: 0 | 1 | 2;
  promotedParentId: string | null;
  hasVisibleChildren: boolean;
  isCollapsed: boolean;
}

export function buildHierarchicalBucket(
  bucketIssues: IssueModel[],
  subIssueMode: SubIssueMode,
  expandedParentIds: ReadonlySet<string>,
  childrenByParentOverride?: ReadonlyMap<string, IssueModel[]>
): HierarchicalListItem[] {
  if (subIssueMode === 'flat') {
    return bucketIssues.map((issue) => ({
      issue,
      depth: 0,
      promotedParentId: null,
      hasVisibleChildren: false,
      isCollapsed: false,
    }));
  }

  if (subIssueMode === 'hidden') {
    return bucketIssues
      .filter((issue) => !issue.parentId)
      .map((issue) => ({
        issue,
        depth: 0,
        promotedParentId: null,
        hasVisibleChildren: false,
        isCollapsed: false,
      }));
  }

  let childrenLookup: ReadonlyMap<string, IssueModel[]>;
  let roots: IssueModel[];

  if (childrenByParentOverride) {
    childrenLookup = childrenByParentOverride;
    roots = bucketIssues;
  } else {
    const bucketIdSet = new Set<string>(bucketIssues.map((i) => i.id));
    const childrenInBucket = new Map<string, IssueModel[]>();
    roots = [];

    for (const issue of bucketIssues) {
      if (issue.parentId && bucketIdSet.has(issue.parentId)) {
        const list = childrenInBucket.get(issue.parentId);
        if (list) list.push(issue);
        else childrenInBucket.set(issue.parentId, [issue]);
      } else {
        roots.push(issue);
      }
    }
    childrenLookup = childrenInBucket;
  }

  const result: HierarchicalListItem[] = [];
  const visited = new Set<string>();

  const visit = (
    issue: IssueModel,
    rawDepth: number,
    promotedParentId: string | null
  ) => {
    if (visited.has(issue.id)) return;
    visited.add(issue.id);

    const children = childrenLookup.get(issue.id) ?? [];
    const hasVisibleChildren = children.length > 0;
    const isExpanded = hasVisibleChildren && expandedParentIds.has(issue.id);
    const isCollapsed = hasVisibleChildren && !isExpanded;
    const depth = (rawDepth >= 2 ? 2 : rawDepth) as 0 | 1 | 2;

    result.push({
      issue,
      depth,
      promotedParentId,
      hasVisibleChildren,
      isCollapsed,
    });

    if (isExpanded) {
      for (const child of children) {
        visit(child, rawDepth + 1, null);
      }
    }
  };

  for (const root of roots) {
    const promotedParentId =
      root.parentId && root.parent ? root.parentId : null;
    visit(root, 0, promotedParentId);
  }

  return result;
}

export class IssueModel {
  id: string;
  identifier: string;
  previousIdentifiers: string[];
  domainId: string;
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
  notes: IssueData['notes'];
  createdAt: number;
  updatedAt: number;
  private store: WorkspaceStore;

  constructor(data: IssueData, store: WorkspaceStore) {
    const normalized = normalizeIssueData(data);
    this.id = normalized.id;
    this.identifier = normalized.identifier ?? normalized.id;
    this.previousIdentifiers = normalized.previousIdentifiers
      ? [...normalized.previousIdentifiers]
      : [];
    this.domainId = normalized.domainId ?? store.defaultDomainId;
    this.number = normalized.number;
    this.title = normalized.title;
    this.description = normalized.description;
    this.status = normalized.status;
    this.priority = normalized.priority;
    this.projectId = normalized.projectId;
    this.milestoneId = normalized.milestoneId;
    this.labels = [...normalized.labels];
    this.parentId = normalized.parentId;
    this.dueDate = normalized.dueDate;
    this.estimate = normalized.estimate;
    this.blockingIds = [...normalized.blockingIds];
    this.blockedByIds = [...normalized.blockedByIds];
    this.duplicateOfId = normalized.duplicateOfId;
    this.sortOrder = normalized.sortOrder;
    this.focused = normalized.focused;
    this.notes = normalized.notes.map((n) => ({ ...n }));
    this.createdAt = normalized.createdAt;
    this.updatedAt = normalized.updatedAt;
    this.store = store;

    makeAutoObservable<IssueModel, 'store'>(
      this,
      { store: false },
      { autoBind: true }
    );
  }

  get domain(): DomainDef {
    return this.store.getDomain(this.domainId);
  }

  get project(): Project | null {
    if (!this.projectId) return null;
    return this.store.projectsById.get(this.projectId) ?? null;
  }

  get milestone(): ProjectMilestone | null {
    if (!this.milestoneId || !this.project) return null;
    return this.project.milestones.find((m) => m.id === this.milestoneId) ?? null;
  }

  get parent(): IssueModel | null {
    if (!this.parentId) return null;
    return this.store.issuesById.get(this.parentId) ?? null;
  }

  get subIssues(): IssueModel[] {
    return this.store.childrenByParentId.get(this.id) ?? [];
  }

  get statusDef(): WorkflowStateDef {
    return this.store.getStatusDef(this.status);
  }

  get statusCategory(): StatusCategory {
    return this.store.getStatusCategory(this.status);
  }

  get subIssueProgress(): { done: number; total: number } {
    const kids = this.subIssues;
    if (kids.length === 0) return { done: 0, total: 0 };
    let done = 0;
    for (const k of kids) {
      const cat = k.statusCategory;
      if (cat === 'completed' || cat === 'canceled') done++;
    }
    return { done, total: kids.length };
  }

  get blockingIssues(): IssueModel[] {
    return this.blockingIds
      .map((id) => this.store.issuesById.get(id))
      .filter((x): x is IssueModel => Boolean(x));
  }

  get blockedByIssues(): IssueModel[] {
    return this.blockedByIds
      .map((id) => this.store.issuesById.get(id))
      .filter((x): x is IssueModel => Boolean(x));
  }

  get duplicateOfIssue(): IssueModel | null {
    if (!this.duplicateOfId) return null;
    return this.store.issuesById.get(this.duplicateOfId) ?? null;
  }

  get dueState(): 'overdue' | 'soon' | 'upcoming' | null {
    return getDueState(this.dueDate, this.statusCategory);
  }

  applyData(raw: IssueData) {
    const data = normalizeIssueData(raw);
    this.identifier = data.identifier ?? data.id;
    this.previousIdentifiers = data.previousIdentifiers
      ? [...data.previousIdentifiers]
      : [];
    this.domainId = data.domainId ?? this.store.defaultDomainId;
    this.title = data.title;
    this.description = data.description;
    this.status = data.status;
    this.priority = data.priority;
    this.projectId = data.projectId;
    this.milestoneId = data.milestoneId;
    this.labels = [...data.labels];
    this.parentId = data.parentId;
    this.dueDate = data.dueDate;
    this.estimate = data.estimate;
    this.blockingIds = [...data.blockingIds];
    this.blockedByIds = [...data.blockedByIds];
    this.duplicateOfId = data.duplicateOfId;
    this.sortOrder = data.sortOrder;
    this.focused = data.focused;
    this.notes = data.notes.map((n) => ({ ...n }));
    this.updatedAt = data.updatedAt;
  }

  toJSON(): IssueData {
    return {
      id: this.id,
      identifier: this.identifier,
      ...(this.previousIdentifiers.length > 0
        ? { previousIdentifiers: toJS(this.previousIdentifiers) }
        : {}),
      domainId: this.domainId,
      number: this.number,
      title: this.title,
      description: this.description,
      status: this.status,
      priority: this.priority,
      projectId: this.projectId,
      milestoneId: this.milestoneId,
      labels: toJS(this.labels),
      parentId: this.parentId,
      dueDate: this.dueDate,
      estimate: this.estimate,
      blockingIds: toJS(this.blockingIds),
      blockedByIds: toJS(this.blockedByIds),
      duplicateOfId: this.duplicateOfId,
      sortOrder: this.sortOrder,
      focused: this.focused,
      notes: toJS(this.notes),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}

export class WorkspaceStore {
  issuesById = observable.map<string, IssueModel>();
  domains: DomainDef[] = DEFAULT_DOMAINS.map((d) => ({ ...d }));
  projects: Project[] = [...DEFAULT_PROJECTS];
  workflowStates: WorkflowStateDef[] = DEFAULT_WORKFLOW_STATES.map((s) => ({ ...s }));
  projectStatuses: ProjectStatusDef[] = DEFAULT_PROJECT_STATUSES.map((s) => ({ ...s }));
  labels: LabelDef[] = [...ALL_DEFAULT_LABELS];
  labelGroups: LabelGroupDef[] = [...DEFAULT_LABEL_GROUPS];
  favorites: FavoriteItem[] = [];
  customViews: CustomView[] = [];
  viewConfigs = observable.map<string, ViewDisplayConfig>();
  isLoaded = false;
  maxNumber = 0;

  activeView: ViewId = 'triage';
  activeDomainId: string | null = null;
  activeProjectId: string | null = null;
  activeCustomViewId: string | null = null;
  activeProjectCursorId: string | null = null;
  pendingMoveProjectDomain: { projectId: string; targetDomainId: string } | null = null;
  projectTab: 'overview' | 'issues' = 'overview';
  projectDetailsOpen = true;
  projectIssuesDetailsOpen = false;
  issueDetailsOpen = false;
  projectsDetailsOpen = false;
  activeMilestoneFilterId: string | null = null;

  projectsDisplay: ProjectDisplayConfig = createDefaultProjectDisplay();
  projectsSearchQuery = '';
  projectAdHocFilters: ProjectFilterRule[] = [];
  savedProjectViews: SavedProjectView[] = [];
  activeSavedProjectViewId: string | null = null;
  createProjectDefaults: CreateProjectDefaults | null = null;

  inputMode: InputMode = 'pointer';
  editingIssueId: string | null = null;
  editingTitleDraft = '';
  detailRenameSignal = 0;
  detailFocusDescriptionSignal = 0;
  detailAddSubIssueSignal = 0;
  projectRenameSignal = 0;

  searchQuery = '';
  adHocFilters: FilterRule[] = [];

  activeIssueId: string | null = null;
  selectionAnchorId: string | null = null;
  selectedIds = observable.set<string>();
  collapsedGroups = observable.set<string>();
  expandedParentIds = observable.set<string>();

  sidebarCollapsed =
    typeof window !== 'undefined' &&
    window.localStorage.getItem('cadence_sidebar_collapsed') === 'true';
  rowDensity: RowDensity =
    typeof window !== 'undefined' &&
    window.localStorage.getItem('cadence_row_density') === 'compact'
      ? 'compact'
      : 'comfortable';
  hideCompletedSubIssues =
    typeof window !== 'undefined' &&
    window.localStorage.getItem('cadence_hide_completed_subissues') === 'true';
  subIssueOrder: SubIssueSortOrder =
    typeof window !== 'undefined' &&
    (window.localStorage.getItem('cadence_subissue_order') === 'status' ||
      window.localStorage.getItem('cadence_subissue_order') === 'priority' ||
      window.localStorage.getItem('cadence_subissue_order') === 'dueDate')
      ? (window.localStorage.getItem('cadence_subissue_order') as SubIssueSortOrder)
      : 'manual';
  statusMoveOrdering: StatusMoveOrdering =
    typeof window !== 'undefined' &&
    (window.localStorage.getItem('cadence_status_move_ordering') === 'first' ||
      window.localStorage.getItem('cadence_status_move_ordering') === 'last')
      ? (window.localStorage.getItem('cadence_status_move_ordering') as StatusMoveOrdering)
      : 'none';

  openIssueId: string | null = null;
  pickerMode: PickerMode = null;
  inlineTargetId: string | null = null;
  projectTargetId: string | null = null;
  pickerAnchor: { top: number; left: number; right: number; bottom: number } | null = null;
  quickCreateDefaultStatus: IssueStatus | null = null;
  quickCreateDefaults: QuickCreateDefaults | null = null;
  labelManagerScope: LabelScope = 'issue';
  viewRenameTargetId: string | null = null;
  contextMenu: ContextMenuState | null = null;
  isCommandPaletteOpen = false;
  isQuickCreateOpen = false;
  isShortcutHelpOpen = false;
  isLabelManagerOpen = false;
  isStatusManagerOpen = false;
  isTemplateManagerOpen = false;
  templateManagerTab: 'issue' | 'project' = 'issue';
  templatePickerMode: 'issue' | 'project' | null = null;
  isSettingsOpen = false;
  settingsTab: 'domains' | 'statuses' | 'labels' | 'templates' | 'sync' = 'statuses';
  issueTemplates: IssueTemplate[] = [];
  projectTemplates: ProjectTemplate[] = [];
  quickCreateTemplateId: string | null = null;
  createProjectTemplateId: string | null = null;
  isCreateProjectOpen = false;
  isFilterOpen = false;
  isDisplayOptionsOpen = false;
  isSaveViewOpen = false;
  isSyncModalOpen = false;
  pendingDeclineIds: string[] = [];

  // Sprint 8 Local Folder + E2EE Vault Sync
  savedFolderHandle: SyncDirectoryHandle | null = null;
  connectedFolderName: string | null = null;
  folderAutoSync = false;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error' = 'idle';
  lastSyncedAt: number | null = null;
  lastSyncError: string | null = null;
  vaultRevision = 1;
  hasVaultPassphrase = false;

  undoStack: UndoEntry[] = [];
  toast: ToastNotice | null = null;

  private toastCounter = 1;
  private toastTimer: number | null = null;
  private dirtyQueue = new Map<string, IssueData>();
  private flushScheduled = false;
  private folderSyncTimer: number | null = null;
  private vaultPassphraseValue: string | null = null;
  private initialized = false;
  private prevVisibleOrder: string[] = [];
  private syncChannel: { post: (msg: SyncMessage) => void; close: () => void };

  constructor() {
    makeAutoObservable<
      WorkspaceStore,
      | 'toastCounter'
      | 'toastTimer'
      | 'dirtyQueue'
      | 'flushScheduled'
      | 'folderSyncTimer'
      | 'vaultPassphraseValue'
      | 'initialized'
      | 'prevVisibleOrder'
      | 'syncChannel'
    >(
      this,
      {
        toastCounter: false,
        toastTimer: false,
        dirtyQueue: false,
        flushScheduled: false,
        folderSyncTimer: false,
        vaultPassphraseValue: false,
        initialized: false,
        prevVisibleOrder: false,
        syncChannel: false,
      },
      { autoBind: true }
    );

    this.syncChannel = createSyncChannel(this.handleSyncMessage);
  }

  init() {
    if (this.initialized) return;
    this.initialized = true;
    void loadOrSeedWorkspace().then(
      ({
        issues,
        domains,
        projects,
        workflowStates,
        projectStatuses,
        labels,
        labelGroups,
        favorites,
        customViews,
        viewConfigs,
      }) => {
        runInAction(() => {
          this.hydrate(
            issues,
            projects,
            labels,
            customViews,
            viewConfigs,
            labelGroups,
            favorites,
            workflowStates,
            undefined,
            undefined,
            projectStatuses,
            domains
          );
        });
      }
    );
    void Promise.all([
      loadMetaValue<SyncDirectoryHandle>('syncFolderHandle'),
      loadMetaValue<boolean>('syncFolderAuto'),
      loadMetaValue<number>('syncLastAt'),
      loadMetaValue<number>('vaultRevision'),
      loadMetaValue<ProjectDisplayConfig>('projectsDisplay'),
      loadMetaValue<SavedProjectView[]>('savedProjectViews'),
      loadMetaValue<IssueTemplate[]>('issueTemplates'),
      loadMetaValue<ProjectTemplate[]>('projectTemplates'),
    ]).then(([handle, autoSync, lastAt, rev, projDisplay, projViews, itpls, ptpls]) => {
      runInAction(() => {
        if (handle) {
          this.savedFolderHandle = handle;
          this.connectedFolderName = handle.name;
        }
        if (typeof autoSync === 'boolean') this.folderAutoSync = autoSync;
        if (typeof lastAt === 'number') this.lastSyncedAt = lastAt;
        if (typeof rev === 'number' && rev > 0) this.vaultRevision = rev;
        if (projDisplay && typeof projDisplay === 'object') {
          const def = createDefaultProjectDisplay();
          this.projectsDisplay = {
            ...def,
            ...projDisplay,
            visibleProperties: Array.isArray(projDisplay.visibleProperties)
              ? [...projDisplay.visibleProperties]
              : def.visibleProperties,
          };
        }
        if (Array.isArray(projViews)) {
          this.savedProjectViews = projViews.filter(
            (v) => v && typeof v.id === 'string' && typeof v.name === 'string'
          );
        }
        this.issueTemplates = Array.isArray(itpls)
          ? itpls
              .filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string')
              .map(normalizeIssueTemplate)
          : DEFAULT_ISSUE_TEMPLATES.map((t) => ({ ...t, subIssues: [...t.subIssues] }));
        this.projectTemplates = Array.isArray(ptpls)
          ? ptpls
              .filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string')
              .map(normalizeProjectTemplate)
          : DEFAULT_PROJECT_TEMPLATES.map((t) => ({
              ...t,
              milestones: [...t.milestones],
              starterIssues: [...t.starterIssues],
            }));
      });
    });
  }

  private handleSyncMessage(msg: SyncMessage) {
    runInAction(() => {
      if (msg.type === 'UPSERT_ISSUES') {
        for (const data of msg.issues) {
          const existing = this.issuesById.get(data.id);
          if (existing) {
            existing.applyData(data);
          } else {
            this.issuesById.set(data.id, new IssueModel(data, this));
          }
          if (data.number > this.maxNumber) this.maxNumber = data.number;
        }
        this.showToast(
          `Synced ${msg.issues.length} update${msg.issues.length > 1 ? 's' : ''} from another tab`,
          false
        );
      } else if (msg.type === 'DELETE_ISSUES') {
        for (const id of msg.ids) {
          this.issuesById.delete(id);
          this.selectedIds.delete(id);
          if (this.openIssueId === id) this.openIssueId = null;
          if (this.editingIssueId === id) {
            this.editingIssueId = null;
            this.editingTitleDraft = '';
          }
        }
        this.reconcileSelectionAndCursor();
      } else if (msg.type === 'SYNC_DOMAINS') {
        this.domains = resolveDomainList(msg.domains, DEFAULT_DOMAINS);
        if (this.activeDomainId && !this.domainsById.has(this.activeDomainId)) {
          this.activeDomainId = null;
        }
      } else if (msg.type === 'SYNC_PROJECTS') {
        this.projects = msg.projects.map(normalizeProject);
        this.reconcileProjectCursor();
      } else if (msg.type === 'SYNC_WORKFLOW_STATES') {
        this.workflowStates =
          Array.isArray(msg.workflowStates) && msg.workflowStates.length > 0
            ? msg.workflowStates.map((s, idx) => normalizeWorkflowState(s, idx))
            : DEFAULT_WORKFLOW_STATES.map((s) => ({ ...s }));
      } else if (msg.type === 'SYNC_PROJECT_STATUSES') {
        this.projectStatuses = resolveProjectStatusList(msg.projectStatuses);
      } else if (msg.type === 'SYNC_LABELS') {
        this.labels = msg.labels.map(normalizeLabel);
      } else if (msg.type === 'SYNC_LABEL_GROUPS') {
        this.labelGroups = msg.labelGroups.map(normalizeLabelGroup);
      } else if (msg.type === 'SYNC_FAVORITES') {
        this.favorites = normalizeFavorites(msg.favorites);
      } else if (msg.type === 'SYNC_CUSTOM_VIEWS') {
        this.customViews = [...msg.customViews];
        if (
          this.activeView === 'custom' &&
          this.activeCustomViewId &&
          !this.customViews.some((v) => v.id === this.activeCustomViewId)
        ) {
          this.setView('all');
        }
      } else if (msg.type === 'SYNC_VIEW_CONFIGS') {
        this.viewConfigs.replace(msg.viewConfigs);
      } else if (msg.type === 'SYNC_TEMPLATES') {
        this.issueTemplates = msg.issueTemplates.map(normalizeIssueTemplate);
        this.projectTemplates = msg.projectTemplates.map(normalizeProjectTemplate);
      } else if (msg.type === 'REPLACE_WORKSPACE') {
        this.hydrate(
          msg.issues,
          msg.projects,
          msg.labels,
          msg.customViews ?? [],
          msg.viewConfigs ?? {},
          msg.labelGroups ?? DEFAULT_LABEL_GROUPS,
          msg.favorites ?? [],
          msg.workflowStates ?? DEFAULT_WORKFLOW_STATES,
          msg.issueTemplates,
          msg.projectTemplates,
          msg.projectStatuses,
          msg.domains
        );
        this.showToast('Workspace updated from another tab', false);
      }
    });
  }

  private hydrate(
    issues: IssueData[],
    projects: Project[],
    labels: LabelDef[] = ALL_DEFAULT_LABELS,
    customViews: CustomView[] = [],
    viewConfigs: Record<string, ViewDisplayConfig> = {},
    labelGroups: LabelGroupDef[] = DEFAULT_LABEL_GROUPS,
    favorites: FavoriteItem[] = [],
    workflowStates: WorkflowStateDef[] = DEFAULT_WORKFLOW_STATES,
    issueTemplates?: IssueTemplate[],
    projectTemplates?: ProjectTemplate[],
    projectStatuses?: ProjectStatusDef[],
    domains?: DomainDef[]
  ) {
    if (Array.isArray(issueTemplates)) {
      this.issueTemplates = issueTemplates.map(normalizeIssueTemplate);
    }
    if (Array.isArray(projectTemplates)) {
      this.projectTemplates = projectTemplates.map(normalizeProjectTemplate);
    }
    if (Array.isArray(projectStatuses)) {
      this.projectStatuses = resolveProjectStatusList(projectStatuses);
    }
    this.domains = resolveDomainList(domains, DEFAULT_DOMAINS);
    if (this.activeDomainId && !this.domains.some((d) => d.id === this.activeDomainId)) {
      this.activeDomainId = null;
    }
    this.issuesById.clear();
    this.projects = Array.isArray(projects)
      ? projects.map(normalizeProject)
      : [...DEFAULT_PROJECTS];
    this.workflowStates =
      Array.isArray(workflowStates) && workflowStates.length > 0
        ? workflowStates.map((s, idx) => normalizeWorkflowState(s, idx))
        : DEFAULT_WORKFLOW_STATES.map((s, idx) => normalizeWorkflowState(s, idx));
    this.labels = Array.isArray(labels)
      ? labels.map(normalizeLabel)
      : [...ALL_DEFAULT_LABELS];
    this.labelGroups = Array.isArray(labelGroups)
      ? labelGroups.map(normalizeLabelGroup)
      : [...DEFAULT_LABEL_GROUPS];
    this.favorites = normalizeFavorites(favorites);
    this.customViews = Array.isArray(customViews)
      ? customViews.map((v) => ({
          ...v,
          filters: Array.isArray(v.filters) ? [...v.filters] : [],
          display: normalizeViewDisplay(v.display),
        }))
      : [];
    const normalizedConfigs: Record<string, ViewDisplayConfig> = {};
    for (const [k, v] of Object.entries(viewConfigs)) {
      normalizedConfigs[k] = normalizeViewDisplay(
        v,
        k === 'triage' || k === 'backlog' ? 'priority' : 'status'
      );
    }
    this.viewConfigs.replace(normalizedConfigs);

    let maxNum = 0;
    for (const data of issues) {
      this.issuesById.set(data.id, new IssueModel(data, this));
      if (data.number > maxNum) maxNum = data.number;
    }
    this.maxNumber = maxNum;
    this.lastPersistedDomains = toJS(this.domains);
    this.lastPersistedProjects = toJS(this.projects);
    this.lastPersistedWorkflowStates = toJS(this.workflowStates);
    this.lastPersistedProjectStatuses = toJS(this.projectStatuses);
    this.lastPersistedLabels = toJS(this.labels);
    this.lastPersistedLabelGroups = toJS(this.labelGroups);
    this.lastPersistedFavorites = toJS(this.favorites);
    this.lastPersistedCustomViews = toJS(this.customViews);
    this.lastPersistedViewConfigs = { ...normalizedConfigs };
    this.isLoaded = true;
    this.reconcileSelectionAndCursor();
    this.reconcileProjectCursor();
    this.openIssueFromHash();
  }

  resolveIssueByKey(rawKey: string): IssueModel | null {
    const upper = rawKey.trim().toUpperCase();
    if (!upper) return null;
    const direct = this.issuesById.get(rawKey) ?? this.issuesById.get(upper);
    if (direct) return direct;
    for (const issue of this.issuesById.values()) {
      if (
        issue.id.toUpperCase() === upper ||
        issue.identifier.toUpperCase() === upper ||
        issue.previousIdentifiers.some((alias) => alias.toUpperCase() === upper)
      ) {
        return issue;
      }
    }
    return null;
  }

  openIssueFromHash(): boolean {
    if (typeof window === 'undefined') return false;
    const hash = window.location.hash;
    const match = hash.match(/#issue=([A-Za-z0-9_-]+)/);
    if (!match) return false;
    const targetId = decodeURIComponent(match[1]);
    const found = this.resolveIssueByKey(targetId);
    if (!found) return false;
    this.activeView = 'all';
    this.activeDomainId = null;
    this.activeProjectId = null;
    this.activeCustomViewId = null;
    this.openIssueId = found.id;
    this.activeIssueId = found.id;
    return true;
  }

  private lastPersistedDomains: DomainDef[] = [];

  private lastPersistedProjects: Project[] = [];
  private lastPersistedWorkflowStates: WorkflowStateDef[] = [];
  private lastPersistedProjectStatuses: ProjectStatusDef[] = [];
  private lastPersistedLabels: LabelDef[] = [];
  private lastPersistedLabelGroups: LabelGroupDef[] = [];
  private lastPersistedFavorites: FavoriteItem[] = [];
  private lastPersistedCustomViews: CustomView[] = [];
  private lastPersistedViewConfigs: Record<string, ViewDisplayConfig> = {};

  private handlePersistError(label: string, err: unknown, rollback?: () => void) {
    const reason = err instanceof Error ? err.message : String(err);
    console.error(`[cadence:persist] Failed to save ${label}:`, err);
    runInAction(() => {
      if (rollback) rollback();
      this.showToast(
        rollback
          ? `Failed to save ${label}: ${reason}. Reverted last change.`
          : `Failed to save ${label}: ${reason}. Changes may not persist after reload.`,
        false
      );
    });
  }

  private flushDirtyIssuesNow() {
    this.flushScheduled = false;
    if (this.dirtyQueue.size === 0) return;
    const batch = Array.from(this.dirtyQueue.values());
    this.dirtyQueue.clear();
    persistIssuesBatch(batch).catch((err) => {
      this.handlePersistError('issues', err);
    });
    this.syncChannel.post({
      type: 'UPSERT_ISSUES',
      issues: batch,
      senderId: TAB_SENDER_ID,
    });
    this.scheduleFolderAutoSync();
  }

  private scheduleFlush() {
    if (this.flushScheduled) return;
    this.flushScheduled = true;
    queueMicrotask(() => {
      if (!this.flushScheduled) return;
      this.flushDirtyIssuesNow();
    });
  }

  private scheduleFolderAutoSync() {
    if (!this.folderAutoSync || !this.savedFolderHandle) return;
    if (this.folderSyncTimer !== null) {
      window.clearTimeout(this.folderSyncTimer);
    }
    this.folderSyncTimer = window.setTimeout(() => {
      this.folderSyncTimer = null;
      void this.pushFolderSync(true);
    }, 1200);
  }

  private saveAndSyncDomains() {
    const plain = toJS(this.domains);
    const prev = this.lastPersistedDomains;
    persistDomains(plain)
      .then(() => {
        this.lastPersistedDomains = plain;
      })
      .catch((err) => {
        this.handlePersistError('domains', err, () => {
          this.domains = resolveDomainList(prev, DEFAULT_DOMAINS);
        });
      });
    this.syncChannel.post({
      type: 'SYNC_DOMAINS',
      domains: plain,
      senderId: TAB_SENDER_ID,
    });
    this.scheduleFolderAutoSync();
  }

  private saveAndSyncProjects() {
    const plain = toJS(this.projects);
    const prev = this.lastPersistedProjects;
    persistProjects(plain)
      .then(() => {
        this.lastPersistedProjects = plain;
      })
      .catch((err) => {
        this.handlePersistError('projects', err, () => {
          this.projects = prev.map(normalizeProject);
          this.reconcileProjectCursor();
        });
      });
    this.syncChannel.post({
      type: 'SYNC_PROJECTS',
      projects: plain,
      senderId: TAB_SENDER_ID,
    });
    this.scheduleFolderAutoSync();
  }

  private saveAndSyncWorkflowStates() {
    const plain = toJS(this.workflowStates);
    const prev = this.lastPersistedWorkflowStates;
    persistWorkflowStates(plain)
      .then(() => {
        this.lastPersistedWorkflowStates = plain;
      })
      .catch((err) => {
        this.handlePersistError('statuses', err, () => {
          this.workflowStates = prev.map((s, idx) => normalizeWorkflowState(s, idx));
        });
      });
    this.syncChannel.post({
      type: 'SYNC_WORKFLOW_STATES',
      workflowStates: plain,
      senderId: TAB_SENDER_ID,
    });
    this.scheduleFolderAutoSync();
  }

  private saveAndSyncProjectStatuses() {
    const plain = toJS(this.projectStatuses);
    const prev = this.lastPersistedProjectStatuses;
    persistProjectStatuses(plain)
      .then(() => {
        this.lastPersistedProjectStatuses = plain;
      })
      .catch((err) => {
        this.handlePersistError('project statuses', err, () => {
          this.projectStatuses = resolveProjectStatusList(prev);
        });
      });
    this.syncChannel.post({
      type: 'SYNC_PROJECT_STATUSES',
      projectStatuses: plain,
      senderId: TAB_SENDER_ID,
    });
    this.scheduleFolderAutoSync();
  }

  private saveAndSyncLabels() {
    const plain = toJS(this.labels);
    const prev = this.lastPersistedLabels;
    persistLabels(plain)
      .then(() => {
        this.lastPersistedLabels = plain;
      })
      .catch((err) => {
        this.handlePersistError('labels', err, () => {
          this.labels = prev.map(normalizeLabel);
        });
      });
    this.syncChannel.post({
      type: 'SYNC_LABELS',
      labels: plain,
      senderId: TAB_SENDER_ID,
    });
    this.scheduleFolderAutoSync();
  }

  private saveAndSyncLabelGroups() {
    const plain = toJS(this.labelGroups);
    const prev = this.lastPersistedLabelGroups;
    persistLabelGroups(plain)
      .then(() => {
        this.lastPersistedLabelGroups = plain;
      })
      .catch((err) => {
        this.handlePersistError('label groups', err, () => {
          this.labelGroups = prev.map(normalizeLabelGroup);
        });
      });
    this.syncChannel.post({
      type: 'SYNC_LABEL_GROUPS',
      labelGroups: plain,
      senderId: TAB_SENDER_ID,
    });
    this.scheduleFolderAutoSync();
  }

  private saveAndSyncFavorites() {
    const plain = toJS(this.favorites);
    const prev = this.lastPersistedFavorites;
    persistFavorites(plain)
      .then(() => {
        this.lastPersistedFavorites = plain;
      })
      .catch((err) => {
        this.handlePersistError('favorites', err, () => {
          this.favorites = normalizeFavorites(prev);
        });
      });
    this.syncChannel.post({
      type: 'SYNC_FAVORITES',
      favorites: plain,
      senderId: TAB_SENDER_ID,
    });
    this.scheduleFolderAutoSync();
  }

  private saveAndSyncCustomViews() {
    const plain = toJS(this.customViews);
    const prev = this.lastPersistedCustomViews;
    persistCustomViews(plain)
      .then(() => {
        this.lastPersistedCustomViews = plain;
      })
      .catch((err) => {
        this.handlePersistError('saved views', err, () => {
          this.customViews = [...prev];
        });
      });
    this.syncChannel.post({
      type: 'SYNC_CUSTOM_VIEWS',
      customViews: plain,
      senderId: TAB_SENDER_ID,
    });
    this.scheduleFolderAutoSync();
  }

  private saveAndSyncViewConfigs() {
    const plain: Record<string, ViewDisplayConfig> = {};
    for (const [k, v] of this.viewConfigs.entries()) {
      plain[k] = toJS(v);
    }
    const prev = this.lastPersistedViewConfigs;
    persistViewConfigs(plain)
      .then(() => {
        this.lastPersistedViewConfigs = plain;
      })
      .catch((err) => {
        this.handlePersistError('display options', err, () => {
          this.viewConfigs.replace(prev);
        });
      });
    this.syncChannel.post({
      type: 'SYNC_VIEW_CONFIGS',
      viewConfigs: plain,
      senderId: TAB_SENDER_ID,
    });
  }

  showToast(message: string, canUndo = false) {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    const id = this.toastCounter++;
    this.toast = { id, message, canUndo };
    this.toastTimer = window.setTimeout(() => {
      runInAction(() => {
        if (this.toast?.id === id) {
          this.toast = null;
        }
      });
    }, 4200);
  }

  dismissToast() {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toast = null;
  }

  // Per-View Display Configs & Filters
  get activeCustomView(): CustomView | null {
    if (this.activeView !== 'custom' || !this.activeCustomViewId) return null;
    return this.customViews.find((v) => v.id === this.activeCustomViewId) ?? null;
  }

  get activeViewKey(): string {
    if (this.activeView === 'project' && this.activeProjectId) {
      return `project:${this.activeProjectId}`;
    }
    if (this.activeView === 'custom' && this.activeCustomViewId) {
      return `custom:${this.activeCustomViewId}`;
    }
    return this.activeView;
  }

  get currentDisplay(): ViewDisplayConfig {
    if (this.activeCustomView) {
      return this.activeCustomView.display;
    }
    const existing = this.viewConfigs.get(this.activeViewKey);
    if (existing) return existing;
    const defaultGroup: GroupByMode =
      this.activeView === 'triage' || this.activeView === 'backlog'
        ? 'priority'
        : 'status';
    return createDefaultViewDisplay(defaultGroup);
  }

  get layoutMode(): LayoutMode {
    return this.currentDisplay.layoutMode;
  }

  get groupBy(): GroupByMode {
    return this.currentDisplay.groupBy;
  }

  get sortBy(): ViewDisplayConfig['sortBy'] {
    return this.currentDisplay.sortBy;
  }

  get sortDirection(): ViewDisplayConfig['sortDirection'] {
    return this.currentDisplay.sortDirection;
  }

  get showCompleted(): boolean {
    return this.currentDisplay.showCompleted;
  }

  get showTriage(): boolean {
    return this.currentDisplay.showTriage ?? true;
  }

  get showEmptyGroups(): boolean {
    return this.currentDisplay.showEmptyGroups;
  }

  get subIssueMode(): SubIssueMode {
    return this.currentDisplay.subIssueMode ?? 'nested';
  }

  get visiblePropertiesSet(): Set<VisibleProperty> {
    return new Set(this.currentDisplay.visibleProperties);
  }

  get canManualReorderList(): boolean {
    return (
      this.activeView !== 'projects' &&
      this.layoutMode === 'list' &&
      this.groupBy === 'none'
    );
  }

  get activeFilters(): FilterRule[] {
    return this.activeCustomView ? this.activeCustomView.filters : this.adHocFilters;
  }

  get minSortOrder(): number {
    let min = 1000;
    for (const issue of this.issuesById.values()) {
      if (issue.sortOrder < min) min = issue.sortOrder;
    }
    return min;
  }

  get maxSortOrder(): number {
    let max = 0;
    for (const issue of this.issuesById.values()) {
      if (issue.sortOrder > max) max = issue.sortOrder;
    }
    return max;
  }

  // Computed Workflow Status Indexes & Lookups
  get workflowStatesById(): Map<string, WorkflowStateDef> {
    const map = new Map<string, WorkflowStateDef>();
    for (const s of this.workflowStates) map.set(s.id, s);
    return map;
  }

  get orderedDomains(): DomainDef[] {
    return [...this.domains].sort((a, b) => a.position - b.position);
  }

  get domainsById(): Map<string, DomainDef> {
    const map = new Map<string, DomainDef>();
    for (const d of this.domains) map.set(d.id, d);
    return map;
  }

  get defaultDomain(): DomainDef {
    return (
      this.domains.find((d) => d.isDefault) ??
      this.orderedDomains[0] ??
      DEFAULT_DOMAINS[0]
    );
  }

  get defaultDomainId(): string {
    return this.defaultDomain.id;
  }

  getDomain(domainId?: string | null): DomainDef {
    if (domainId) {
      const found = this.domainsById.get(domainId);
      if (found) return found;
    }
    return this.defaultDomain;
  }

  get isCrossDomainView(): boolean {
    if (this.domains.length <= 1) return false;
    if (this.activeView === 'project') return false;
    if (this.activeView === 'triage') return this.activeDomainId === null;
    if (this.activeView === 'custom' && this.activeCustomViewId) {
      const cv = this.customViews.find((v) => v.id === this.activeCustomViewId);
      if (cv?.domainId) return false;
    }
    return this.activeDomainId === null;
  }

  get effectiveDomainId(): string | null {
    if (this.activeView === 'project' && this.activeProjectId) {
      return this.projectsById.get(this.activeProjectId)?.domainId ?? this.defaultDomainId;
    }
    if (this.activeView === 'custom' && this.activeCustomViewId) {
      const cv = this.customViews.find((v) => v.id === this.activeCustomViewId);
      if (cv?.domainId && this.domainsById.has(cv.domainId)) return cv.domainId;
    }
    return this.activeDomainId;
  }

  workflowStatesForDomain(domainId?: string | null): WorkflowStateDef[] {
    if (!domainId) return this.workflowStates;
    const scoped = this.workflowStates.filter(
      (s) => (s.domainId ?? this.defaultDomainId) === domainId
    );
    return scoped.length > 0 ? scoped : this.workflowStates;
  }

  orderedWorkflowStatesForDomain(
    domainId?: string | null,
    categoryOrder: StatusCategory[] = STATUS_DISPLAY_CATEGORY_ORDER
  ): WorkflowStateDef[] {
    const rank = new Map<StatusCategory, number>(
      categoryOrder.map((c, idx) => [c, idx])
    );
    return [...this.workflowStatesForDomain(domainId)].sort((a, b) => {
      const catDiff = (rank.get(a.category) ?? 99) - (rank.get(b.category) ?? 99);
      if (catDiff !== 0) return catDiff;
      return a.position - b.position;
    });
  }

  defaultIssueStatusIdForDomain(domainId?: string | null): string {
    const states = this.workflowStatesForDomain(domainId);
    return (
      states.find((s) => s.isDefault)?.id ??
      states.find((s) => s.category === 'unstarted')?.id ??
      states.find((s) => s.category === 'backlog')?.id ??
      states[0]?.id ??
      this.defaultIssueStatusId
    );
  }

  categoryDefaultStatusIdForDomain(
    domainId: string | null | undefined,
    category: StatusCategory
  ): string {
    const states = this.workflowStatesForDomain(domainId);
    const chosen = pickStateForCategory(states, category);
    return chosen?.id ?? this.getCategoryDefaultStatusId(category);
  }

  labelsForDomain(scope: LabelScope, domainId?: string | null): LabelDef[] {
    return this.labels.filter(
      (l) => l.scope === scope && isLabelVisibleInDomain(l, domainId)
    );
  }

  labelGroupsForDomain(scope: LabelScope, domainId?: string | null): LabelGroupDef[] {
    return this.labelGroups.filter(
      (g) => g.scope === scope && isLabelVisibleInDomain(g, domainId)
    );
  }

  domainCounts(domainId: string): { issues: number; projects: number } {
    let issues = 0;
    for (const i of this.issuesById.values()) {
      if (i.domainId === domainId) issues++;
    }
    let projects = 0;
    for (const p of this.projects) {
      if ((p.domainId ?? this.defaultDomainId) === domainId) projects++;
    }
    return { issues, projects };
  }

  setActiveDomain(domainId: string | null) {
    this.activeDomainId = domainId && this.domainsById.has(domainId) ? domainId : null;
    this.reconcileSelectionAndCursor();
    this.reconcileProjectCursor();
  }

  private sortStatesByCategoryOrder(categoryOrder: StatusCategory[]): WorkflowStateDef[] {
    const rank = new Map<StatusCategory, number>(
      categoryOrder.map((c, idx) => [c, idx])
    );
    return [...this.workflowStates].sort((a, b) => {
      const catDiff = (rank.get(a.category) ?? 99) - (rank.get(b.category) ?? 99);
      if (catDiff !== 0) return catDiff;
      return a.position - b.position;
    });
  }

  get orderedWorkflowStates(): WorkflowStateDef[] {
    return this.sortStatesByCategoryOrder(STATUS_DISPLAY_CATEGORY_ORDER);
  }

  get settingsOrderedWorkflowStates(): WorkflowStateDef[] {
    return this.sortStatesByCategoryOrder(STATUS_CATEGORY_ORDER);
  }

  get boardOrderedWorkflowStates(): WorkflowStateDef[] {
    return this.sortStatesByCategoryOrder(STATUS_BOARD_CATEGORY_ORDER);
  }

  get defaultIssueStatusId(): string {
    return (
      this.workflowStates.find((s) => s.isDefault)?.id ??
      this.workflowStates.find((s) => s.category === 'unstarted')?.id ??
      this.workflowStates.find((s) => s.category === 'backlog')?.id ??
      this.workflowStates[0]?.id ??
      'todo'
    );
  }

  getStatusDef(statusId: string): WorkflowStateDef {
    const existing = this.workflowStatesById.get(statusId);
    if (existing) return existing;
    const builtIn = FALLBACK_DEFAULT_STATES_BY_ID.get(statusId);
    if (builtIn) return builtIn;
    const category = inferFallbackCategory(statusId);
    return {
      id: statusId,
      name: STATUS_META[statusId as keyof typeof STATUS_META]?.label ?? statusId,
      color: STATUS_CATEGORY_META[category].defaultColor,
      category,
      position: 0,
    };
  }

  getStatusCategory(statusId: string): StatusCategory {
    return this.workflowStatesById.get(statusId)?.category ?? inferFallbackCategory(statusId);
  }

  getCategoryDefaultStatusId(category: StatusCategory): string {
    const candidates = this.workflowStates
      .filter((s) => s.category === category)
      .sort((a, b) => a.position - b.position);
    const chosen = candidates.find((s) => s.isDefault) ?? candidates[0];
    if (chosen) return chosen.id;
    const fallback = DEFAULT_WORKFLOW_STATES.find((s) => s.category === category);
    return fallback?.id ?? this.defaultIssueStatusId;
  }

  getStatusRank(statusId: string): number {
    const idx = this.settingsOrderedWorkflowStates.findIndex((s) => s.id === statusId);
    if (idx !== -1) return idx;
    const cat = this.getStatusCategory(statusId);
    return STATUS_CATEGORY_ORDER.indexOf(cat);
  }

  workflowStatesByCategory(
    category: StatusCategory,
    domainId?: string | null
  ): WorkflowStateDef[] {
    const source = domainId ? this.workflowStatesForDomain(domainId) : this.workflowStates;
    return source
      .filter((s) => s.category === category)
      .sort((a, b) => a.position - b.position);
  }

  getStartedProgress(statusId: string): number | undefined {
    const def = this.workflowStatesById.get(statusId);
    if (!def || def.category !== 'started') return undefined;
    const inCat = this.workflowStatesByCategory(
      'started',
      def.domainId ?? this.defaultDomainId
    );
    const idx = inCat.findIndex((s) => s.id === statusId);
    if (idx === -1 || inCat.length <= 1) return 0.5;
    return 0.16 + (0.68 * idx) / (inCat.length - 1);
  }

  get issueCountByStatus(): Map<string, number> {
    const map = new Map<string, number>();
    for (const issue of this.issuesById.values()) {
      map.set(issue.status, (map.get(issue.status) ?? 0) + 1);
    }
    return map;
  }

  // Custom Project Statuses (Sprint C1 — mirrors WorkflowStateDef)
  get projectStatusesById(): Map<string, ProjectStatusDef> {
    const map = new Map<string, ProjectStatusDef>();
    for (const s of this.projectStatuses) map.set(s.id, s);
    return map;
  }

  get orderedProjectStatuses(): ProjectStatusDef[] {
    return sortProjectStatusesByCategory(this.projectStatuses, PROJECT_STATUS_CATEGORY_ORDER);
  }

  get defaultProjectStatusId(): string {
    return (
      this.projectStatuses.find((s) => s.isDefault)?.id ??
      this.projectStatuses.find((s) => s.category === 'planned')?.id ??
      this.projectStatuses[0]?.id ??
      'planned'
    );
  }

  getProjectStatusDef(statusId: string): ProjectStatusDef {
    const existing = this.projectStatusesById.get(statusId);
    if (existing) return existing;
    const builtIn = DEFAULT_PROJECT_STATUSES.find((s) => s.id === statusId);
    if (builtIn) return builtIn;
    const meta = PROJECT_STATUS_META[statusId as keyof typeof PROJECT_STATUS_META];
    return {
      id: statusId,
      name: meta?.label ?? statusId,
      color: meta?.color ?? PROJECT_STATUS_CATEGORY_META.planned.defaultColor,
      category: 'planned',
      position: 0,
    };
  }

  getProjectStatusCategory(statusId: string): ProjectStatusCategory {
    return this.getProjectStatusDef(statusId).category;
  }

  projectStatusesByCategory(category: ProjectStatusCategory): ProjectStatusDef[] {
    return this.projectStatuses
      .filter((s) => s.category === category)
      .sort((a, b) => a.position - b.position);
  }

  get projectCountByStatus(): Map<string, number> {
    const map = new Map<string, number>();
    for (const project of this.projects) {
      map.set(project.status, (map.get(project.status) ?? 0) + 1);
    }
    return map;
  }

  // Computed Indexes
  get projectsById(): Map<string, Project> {
    const map = new Map<string, Project>();
    for (const p of this.projects) map.set(p.id, p);
    return map;
  }

  get activeProjects(): Project[] {
    return this.projects.filter((p) => !p.archived);
  }

  get archivedProjects(): Project[] {
    return this.projects.filter((p) => Boolean(p.archived));
  }

  get labelsById(): Map<string, LabelDef> {
    const map = new Map<string, LabelDef>();
    for (const l of this.labels) map.set(l.id, l);
    return map;
  }

  get labelGroupsById(): Map<string, LabelGroupDef> {
    const map = new Map<string, LabelGroupDef>();
    for (const g of this.labelGroups) map.set(g.id, g);
    return map;
  }

  get issueLabelGroups(): LabelGroupDef[] {
    return this.labelGroups.filter((g) => g.scope === 'issue');
  }

  get projectLabelGroups(): LabelGroupDef[] {
    return this.labelGroups.filter((g) => g.scope === 'project');
  }

  get issueLabels(): LabelDef[] {
    return this.labels.filter((l) => l.scope === 'issue');
  }

  get projectLabels(): LabelDef[] {
    return this.labels.filter((l) => l.scope === 'project');
  }

  get allIssuesSorted(): IssueModel[] {
    return Array.from(this.issuesById.values()).sort((a, b) => b.number - a.number);
  }

  get childrenByParentId(): Map<string, IssueModel[]> {
    const map = new Map<string, IssueModel[]>();
    for (const issue of this.allIssuesSorted) {
      if (!issue.parentId) continue;
      const list = map.get(issue.parentId);
      if (list) list.push(issue);
      else map.set(issue.parentId, [issue]);
    }
    return map;
  }

  getProjectStats(projectId: string): {
    total: number;
    done: number;
    inProgress: number;
    todo: number;
    overdue: number;
    progressPct: number;
    pointsTotal: number;
    pointsDone: number;
  } {
    let total = 0;
    let done = 0;
    let inProgress = 0;
    let todo = 0;
    let overdue = 0;
    let pointsTotal = 0;
    let pointsDone = 0;

    for (const issue of this.issuesById.values()) {
      const cat = issue.statusCategory;
      if (issue.projectId !== projectId || cat === 'canceled') continue;
      total++;
      if (issue.estimate !== null) {
        pointsTotal += issue.estimate;
        if (cat === 'completed') pointsDone += issue.estimate;
      }
      if (cat === 'completed') done++;
      else if (cat === 'started') inProgress++;
      else todo++;

      if (issue.dueState === 'overdue') overdue++;
    }

    const weighted = done + inProgress * 0.25;
    const progressPct = total === 0 ? 0 : Math.round((weighted / total) * 100);
    return { total, done, inProgress, todo, overdue, progressPct, pointsTotal, pointsDone };
  }

  getMilestoneStats(
    projectId: string,
    milestoneId: string
  ): { total: number; inProgress: number; done: number; progressPct: number } {
    let total = 0;
    let inProgress = 0;
    let done = 0;
    for (const issue of this.issuesById.values()) {
      const cat = issue.statusCategory;
      if (
        issue.projectId !== projectId ||
        issue.milestoneId !== milestoneId ||
        cat === 'canceled'
      ) {
        continue;
      }
      total++;
      if (cat === 'completed') done++;
      else if (cat === 'started') inProgress++;
    }
    const weighted = done + inProgress * 0.25;
    const progressPct = total === 0 ? 0 : Math.round((weighted / total) * 100);
    return { total, inProgress, done, progressPct };
  }

  get counts() {
    let triage = 0;
    let focus = 0;
    let active = 0;
    let backlog = 0;
    const byProject = new Map<string, number>();

    for (const issue of this.issuesById.values()) {
      const cat = issue.statusCategory;
      if (cat === 'triage') triage++;
      if (issue.focused && cat !== 'completed' && cat !== 'canceled') {
        focus++;
      }
      if (cat === 'started' || cat === 'unstarted' || cat === 'completed') {
        active++;
      }
      if (cat === 'backlog') backlog++;
      if (issue.projectId && cat !== 'canceled') {
        byProject.set(issue.projectId, (byProject.get(issue.projectId) ?? 0) + 1);
      }
    }

    return {
      triage,
      focus,
      active,
      backlog,
      all: this.issuesById.size,
      projects: this.activeProjects.length,
      byProject,
    };
  }

  matchesCurrentView(issue: IssueModel): boolean {
    const cat = issue.statusCategory;
    if (
      this.activeDomainId &&
      this.activeView !== 'triage' &&
      this.activeView !== 'project' &&
      this.activeView !== 'projects' &&
      issue.domainId !== this.activeDomainId
    ) {
      return false;
    }
    switch (this.activeView) {
      case 'triage':
        return cat === 'triage';
      case 'focus':
        return issue.focused && cat !== 'completed' && cat !== 'canceled';
      case 'active':
        return cat === 'started' || cat === 'unstarted' || cat === 'completed';
      case 'backlog':
        return cat === 'backlog';
      case 'project':
        if (issue.projectId !== this.activeProjectId) return false;
        if (this.activeMilestoneFilterId) {
          if (this.activeMilestoneFilterId === '__none__') {
            if (issue.milestoneId !== null) return false;
          } else if (issue.milestoneId !== this.activeMilestoneFilterId) {
            return false;
          }
        }
        return true;
      case 'projects':
        return false;
      case 'custom': {
        const cv = this.customViews.find((v) => v.id === this.activeCustomViewId);
        if (cv?.domainId && issue.domainId !== cv.domainId) return false;
        return true;
      }
      case 'all':
        return true;
    }
  }

  private matchesFilters(issue: IssueModel): boolean {
    const rules = this.activeFilters;
    if (rules.length === 0) return true;

    const isByField = new Map<FilterField, FilterRule[]>();
    const isNotRules: FilterRule[] = [];

    for (const r of rules) {
      if (r.operator === 'is') {
        const list = isByField.get(r.field);
        if (list) list.push(r);
        else isByField.set(r.field, [r]);
      } else {
        isNotRules.push(r);
      }
    }

    for (const fieldRules of isByField.values()) {
      if (!fieldRules.some((r) => matchesSingleRule(issue, r))) return false;
    }
    for (const r of isNotRules) {
      if (!matchesSingleRule(issue, r)) return false;
    }
    return true;
  }

  private matchesSearch(issue: IssueModel, q: string): boolean {
    if (!q) return true;
    return (
      issue.id.toLowerCase().includes(q) ||
      issue.identifier.toLowerCase().includes(q) ||
      issue.previousIdentifiers.some((alias) => alias.toLowerCase().includes(q)) ||
      issue.title.toLowerCase().includes(q) ||
      (issue.project?.name.toLowerCase().includes(q) ?? false) ||
      (issue.milestone?.title.toLowerCase().includes(q) ?? false)
    );
  }

  get filteredIssues(): IssueModel[] {
    const q = this.searchQuery.trim().toLowerCase();
    const showCompleted = this.showCompleted;
    const showTriage = this.showTriage;
    const sortBy = this.sortBy;
    const dirMult = this.sortDirection === 'asc' ? 1 : -1;

    const matched: IssueModel[] = [];
    for (const issue of this.issuesById.values()) {
      if (!this.matchesCurrentView(issue)) continue;
      const cat = issue.statusCategory;
      if (!showCompleted && (cat === 'completed' || cat === 'canceled')) {
        continue;
      }
      if (!showTriage && this.activeView !== 'triage' && cat === 'triage') {
        continue;
      }
      if (!this.matchesFilters(issue)) continue;
      if (q && !this.matchesSearch(issue, q)) continue;
      matched.push(issue);
    }

    matched.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'manual':
          cmp = a.sortOrder - b.sortOrder;
          if (cmp === 0) cmp = b.number - a.number;
          return cmp;
        case 'priority':
          cmp = PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight;
          break;
        case 'dueDate': {
          if (a.dueDate === null && b.dueDate === null) cmp = 0;
          else if (a.dueDate === null) return 1;
          else if (b.dueDate === null) return -1;
          else cmp = a.dueDate - b.dueDate;
          break;
        }
        case 'updatedAt':
          cmp = b.updatedAt - a.updatedAt;
          break;
        case 'createdAt':
          cmp = b.createdAt - a.createdAt;
          break;
        case 'title':
          cmp = a.title.localeCompare(b.title);
          break;
      }
      if (cmp !== 0) return cmp * dirMult;
      return b.number - a.number;
    });

    return matched;
  }

  get hiddenByDisplayCount(): number {
    if (this.activeView === 'projects') return 0;
    const showCompleted = this.showCompleted;
    const showTriage = this.showTriage;
    const hideChildren = this.layoutMode === 'list' && this.subIssueMode === 'hidden';
    const hideTriageHere = !showTriage && this.activeView !== 'triage';
    if (showCompleted && !hideChildren && !hideTriageHere) return 0;

    const q = this.searchQuery.trim().toLowerCase();
    let hidden = 0;
    for (const issue of this.issuesById.values()) {
      if (!this.matchesCurrentView(issue)) continue;
      if (!this.matchesFilters(issue)) continue;
      if (q && !this.matchesSearch(issue, q)) continue;
      const cat = issue.statusCategory;
      const hiddenCompleted =
        !showCompleted && (cat === 'completed' || cat === 'canceled');
      const hiddenTriage = hideTriageHere && cat === 'triage';
      const hiddenSub = hideChildren && Boolean(issue.parentId);
      if (hiddenCompleted || hiddenTriage || hiddenSub) hidden++;
    }
    return hidden;
  }

  get filteredHierarchyContext(): {
    topLevelIssues: IssueModel[];
    childrenByParent: Map<string, IssueModel[]>;
  } {
    const filtered = this.filteredIssues;
    const mode = this.subIssueMode;
    const childrenByParent = new Map<string, IssueModel[]>();

    if (mode === 'flat') {
      return { topLevelIssues: filtered, childrenByParent };
    }

    if (mode === 'hidden') {
      return {
        topLevelIssues: filtered.filter((i) => !i.parentId),
        childrenByParent,
      };
    }

    const filteredIdSet = new Set<string>(filtered.map((i) => i.id));
    const topLevelIssues: IssueModel[] = [];
    for (const issue of filtered) {
      if (issue.parentId && filteredIdSet.has(issue.parentId)) {
        const list = childrenByParent.get(issue.parentId);
        if (list) list.push(issue);
        else childrenByParent.set(issue.parentId, [issue]);
      } else {
        topLevelIssues.push(issue);
      }
    }
    return { topLevelIssues, childrenByParent };
  }

  get visualOrderedIds(): string[] {
    const list = this.filteredIssues;
    if (this.layoutMode === 'board') {
      const order = this.boardOrderedWorkflowStates.map((s) => s.id);
      const buckets = new Map<string, string[]>();
      for (const s of order) buckets.set(s, []);
      for (const issue of list) {
        if (!buckets.has(issue.status)) {
          order.push(issue.status);
          buckets.set(issue.status, []);
        }
        buckets.get(issue.status)!.push(issue.id);
      }
      return order.flatMap((s) => buckets.get(s) ?? []);
    }

    const mode = this.subIssueMode;
    const { topLevelIssues, childrenByParent } = this.filteredHierarchyContext;
    const flattenBucket = (bucket: IssueModel[]) =>
      buildHierarchicalBucket(
        bucket,
        mode,
        this.expandedParentIds,
        childrenByParent
      ).map((item) => item.issue.id);

    if (this.groupBy === 'none') {
      return flattenBucket(topLevelIssues);
    }

    if (this.groupBy === 'status') {
      if (this.isCrossDomainView) {
        const order = STATUS_DISPLAY_CATEGORY_ORDER;
        const buckets = new Map<StatusCategory, IssueModel[]>();
        for (const cat of order) buckets.set(cat, []);
        for (const issue of topLevelIssues) {
          const cat = this.getStatusCategory(issue.status);
          buckets.get(cat)?.push(issue);
        }
        return order.flatMap((cat) =>
          this.collapsedGroups.has(`status-cat:${cat}`)
            ? []
            : flattenBucket(buckets.get(cat) ?? [])
        );
      }
      const scopedStates = this.orderedWorkflowStatesForDomain(this.effectiveDomainId);
      const order = scopedStates.map((s) => s.id);
      const buckets = new Map<string, IssueModel[]>();
      for (const s of order) buckets.set(s, []);
      for (const issue of topLevelIssues) {
        if (!buckets.has(issue.status)) {
          order.push(issue.status);
          buckets.set(issue.status, []);
        }
        buckets.get(issue.status)!.push(issue);
      }
      return order.flatMap((s) =>
        this.collapsedGroups.has(`status:${s}`)
          ? []
          : flattenBucket(buckets.get(s) ?? [])
      );
    }

    if (this.groupBy === 'domain') {
      const order = this.orderedDomains.map((d) => d.id);
      const buckets = new Map<string, IssueModel[]>();
      for (const id of order) buckets.set(id, []);
      for (const issue of topLevelIssues) {
        const key = issue.domainId || this.defaultDomainId;
        if (!buckets.has(key)) {
          order.push(key);
          buckets.set(key, []);
        }
        buckets.get(key)!.push(issue);
      }
      return order.flatMap((id) =>
        this.collapsedGroups.has(`domain:${id}`)
          ? []
          : flattenBucket(buckets.get(id) ?? [])
      );
    }

    if (this.groupBy === 'priority') {
      const buckets = new Map<IssuePriority, IssueModel[]>();
      for (const p of PRIORITY_ORDER) buckets.set(p, []);
      for (const issue of topLevelIssues) buckets.get(issue.priority)?.push(issue);
      return PRIORITY_ORDER.flatMap((p) =>
        this.collapsedGroups.has(`priority:${p}`)
          ? []
          : flattenBucket(buckets.get(p) ?? [])
      );
    }

    if (this.groupBy === 'label') {
      const buckets = new Map<string, IssueModel[]>();
      const issueLabels = this.issueLabels;
      for (const l of issueLabels) buckets.set(l.id, []);
      buckets.set('none', []);
      for (const issue of topLevelIssues) {
        const key = issue.labels[0] ?? 'none';
        const arr = buckets.get(key);
        if (arr) arr.push(issue);
        else buckets.get('none')!.push(issue);
      }
      const keys = [...issueLabels.map((l) => l.id), 'none'];
      return keys.flatMap((k) =>
        this.collapsedGroups.has(`label:${k}`)
          ? []
          : flattenBucket(buckets.get(k) ?? [])
      );
    }

    const buckets = new Map<string, IssueModel[]>();
    for (const p of this.projects) buckets.set(p.id, []);
    buckets.set('none', []);
    for (const issue of topLevelIssues) {
      const key = issue.projectId ?? 'none';
      const arr = buckets.get(key);
      if (arr) arr.push(issue);
      else buckets.get('none')!.push(issue);
    }
    const keys = [...this.projects.map((p) => p.id), 'none'];
    return keys.flatMap((k) =>
      this.collapsedGroups.has(`project:${k}`)
        ? []
        : flattenBucket(buckets.get(k) ?? [])
    );
  }

  get resolvedTargetIds(): string[] {
    if (this.inlineTargetId) return [this.inlineTargetId];
    if (this.openIssueId) return [this.openIssueId];
    if (this.selectedIds.size > 0) return Array.from(this.selectedIds);
    if (this.activeIssueId) return [this.activeIssueId];
    return [];
  }

  get resolvedProjectTargetId(): string | null {
    if (this.projectTargetId) return this.projectTargetId;
    if (this.activeView === 'project' && this.activeProjectId) {
      return this.activeProjectId;
    }
    if (this.activeView === 'projects' && this.activeProjectCursorId) {
      return this.activeProjectCursorId;
    }
    return null;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get openIssue(): IssueModel | null {
    if (!this.openIssueId) return null;
    return this.issuesById.get(this.openIssueId) ?? null;
  }

  get hasOverlayOpen(): boolean {
    return (
      this.contextMenu !== null ||
      this.pickerMode !== null ||
      this.pendingMoveProjectDomain !== null ||
      this.isCommandPaletteOpen ||
      this.isQuickCreateOpen ||
      this.isShortcutHelpOpen ||
      this.isLabelManagerOpen ||
      this.isStatusManagerOpen ||
      this.isTemplateManagerOpen ||
      this.templatePickerMode !== null ||
      this.isSettingsOpen ||
      this.isCreateProjectOpen ||
      this.isFilterOpen ||
      this.isDisplayOptionsOpen ||
      this.isSaveViewOpen ||
      this.isSyncModalOpen ||
      this.pendingDeclineIds.length > 0
    );
  }

  get actionContext(): ActionContext {
    return {
      activeView: this.activeView,
      activeProjectId: this.activeProjectId,
      activeCustomViewId: this.activeCustomViewId,
      activeProjectCursorId: this.activeProjectCursorId,
      layoutMode: this.layoutMode,
      groupBy: this.groupBy,
      sortBy: this.sortBy,
      subIssueMode: this.subIssueMode,
      rowDensity: this.rowDensity,
      sidebarCollapsed: this.sidebarCollapsed,
      inputMode: this.inputMode,
      editingIssueId: this.editingIssueId,
      openIssueId: this.openIssueId,
      activeIssueId: this.activeIssueId,
      selectedIds: new Set(this.selectedIds),
      targetIds: this.resolvedTargetIds,
      pickerMode: this.pickerMode,
      isCommandPaletteOpen: this.isCommandPaletteOpen,
      isQuickCreateOpen: this.isQuickCreateOpen,
      isShortcutHelpOpen: this.isShortcutHelpOpen,
      isLabelManagerOpen: this.isLabelManagerOpen,
      isStatusManagerOpen: this.isStatusManagerOpen,
      isTemplateManagerOpen: this.isTemplateManagerOpen,
      isCreateProjectOpen: this.isCreateProjectOpen,
      isFilterOpen: this.isFilterOpen,
      isDisplayOptionsOpen: this.isDisplayOptionsOpen,
      isSaveViewOpen: this.isSaveViewOpen,
      isSyncModalOpen: this.isSyncModalOpen,
      isContextMenuOpen: this.contextMenu !== null,
      canUndo: this.canUndo,
      hasOverlayOpen: this.hasOverlayOpen,
    };
  }

  private reconcileProjectCursor() {
    if (this.projects.length === 0) {
      this.activeProjectCursorId = null;
      return;
    }
    if (
      this.activeProjectCursorId &&
      this.projectsById.has(this.activeProjectCursorId)
    ) {
      return;
    }
    this.activeProjectCursorId = this.activeProjects[0]?.id ?? this.projects[0].id;
  }

  private reconcileSelectionAndCursor() {
    const visible = this.visualOrderedIds;
    const visibleSet = new Set(visible);

    for (const id of Array.from(this.selectedIds)) {
      if (!visibleSet.has(id)) this.selectedIds.delete(id);
    }

    if (this.selectionAnchorId && !visibleSet.has(this.selectionAnchorId)) {
      this.selectionAnchorId = null;
    }

    if (this.editingIssueId && !visibleSet.has(this.editingIssueId)) {
      this.editingIssueId = null;
      this.editingTitleDraft = '';
    }

    if (visible.length === 0) {
      this.activeIssueId = null;
      this.prevVisibleOrder = [];
      return;
    }

    if (this.activeIssueId && visibleSet.has(this.activeIssueId)) {
      this.prevVisibleOrder = visible;
      return;
    }

    const prev = this.prevVisibleOrder;
    if (this.activeIssueId && prev.length > 0) {
      const oldIdx = prev.indexOf(this.activeIssueId);
      if (oldIdx !== -1) {
        let replacement: string | undefined;
        for (let i = oldIdx + 1; i < prev.length; i++) {
          if (visibleSet.has(prev[i])) {
            replacement = prev[i];
            break;
          }
        }
        if (!replacement) {
          for (let i = oldIdx - 1; i >= 0; i--) {
            if (visibleSet.has(prev[i])) {
              replacement = prev[i];
              break;
            }
          }
        }
        this.activeIssueId = replacement ?? visible[0];
        this.prevVisibleOrder = visible;
        return;
      }
    }

    this.activeIssueId = visible[0];
    this.prevVisibleOrder = visible;
  }

  // Input Mode & Inline Editing Actions
  setInputMode(mode: InputMode) {
    this.inputMode = mode;
  }

  startInlineRename(id: string) {
    const issue = this.issuesById.get(id);
    if (!issue) return;
    this.activeIssueId = id;
    this.editingIssueId = id;
    this.editingTitleDraft = issue.title;
  }

  setEditingTitleDraft(draft: string) {
    this.editingTitleDraft = draft;
  }

  commitInlineRename() {
    if (!this.editingIssueId) return;
    const id = this.editingIssueId;
    const trimmed = this.editingTitleDraft.trim();
    const issue = this.issuesById.get(id);
    this.editingIssueId = null;
    this.editingTitleDraft = '';

    if (issue && trimmed && trimmed !== issue.title) {
      this.patchIssues([id], { title: trimmed }, 'Renamed issue');
    }
  }

  cancelInlineRename() {
    this.editingIssueId = null;
    this.editingTitleDraft = '';
  }

  triggerDetailRename() {
    this.detailRenameSignal++;
  }

  triggerDetailFocusDescription() {
    this.detailFocusDescriptionSignal++;
  }

  triggerDetailAddSubIssue() {
    this.detailAddSubIssueSignal++;
  }

  triggerProjectRename() {
    this.projectRenameSignal++;
  }

  // Navigation & Display Config Actions
  setView(
    view: ViewId,
    targetId: string | null = null,
    options?: { projectTab?: 'overview' | 'issues'; domainId?: string | null }
  ) {
    this.cancelInlineRename();
    this.contextMenu = null;
    const prevProjectId = this.activeProjectId;
    this.activeView = view;
    this.activeProjectId = view === 'project' ? targetId : null;
    this.activeCustomViewId = view === 'custom' ? targetId : null;
    if (options && 'domainId' in options) {
      this.activeDomainId =
        options.domainId && this.domainsById.has(options.domainId)
          ? options.domainId
          : null;
    } else if (view === 'triage') {
      this.activeDomainId = null;
    } else if (view === 'project' && targetId) {
      const proj = this.projectsById.get(targetId);
      if (proj) this.activeDomainId = proj.domainId ?? this.defaultDomainId;
    }
    if (view !== 'project' || prevProjectId !== targetId) {
      this.activeMilestoneFilterId = null;
    }
    if (view === 'project') {
      this.projectTab = options?.projectTab ?? 'overview';
    } else {
      this.projectTab = 'overview';
    }
    this.openIssueId = null;
    this.selectedIds.clear();
    this.selectionAnchorId = null;
    this.activeIssueId = null;
    if (view !== 'custom') {
      this.adHocFilters = [];
    }
    this.reconcileSelectionAndCursor();
    this.reconcileProjectCursor();
  }

  get isProjectDetailsVisible(): boolean {
    return this.projectTab === 'overview'
      ? this.projectDetailsOpen
      : this.projectIssuesDetailsOpen;
  }

  get isDetailsVisible(): boolean {
    if (this.activeView === 'project') return this.isProjectDetailsVisible;
    if (this.activeView === 'projects') return this.projectsDetailsOpen;
    return this.issueDetailsOpen;
  }

  setProjectTab(tab: 'overview' | 'issues') {
    this.projectTab = tab;
  }

  toggleProjectDetailsSidebar() {
    if (this.activeView === 'project') {
      if (this.projectTab === 'overview') {
        this.projectDetailsOpen = !this.projectDetailsOpen;
      } else {
        this.projectIssuesDetailsOpen = !this.projectIssuesDetailsOpen;
      }
      return;
    }
    if (this.activeView === 'projects') {
      this.projectsDetailsOpen = !this.projectsDetailsOpen;
      return;
    }
    this.issueDetailsOpen = !this.issueDetailsOpen;
  }

  toggleIssueDetailsDrawer() {
    this.issueDetailsOpen = !this.issueDetailsOpen;
  }

  toggleProjectsDetailsDrawer() {
    this.projectsDetailsOpen = !this.projectsDetailsOpen;
  }

  setMilestoneFilter(milestoneId: string | null) {
    this.activeMilestoneFilterId = milestoneId;
    this.reconcileSelectionAndCursor();
  }

  filterIssuesByMilestone(projectId: string, milestoneId: string) {
    this.setView('project', projectId, { projectTab: 'issues' });
    this.activeMilestoneFilterId = milestoneId;
    this.reconcileSelectionAndCursor();
  }

  updateDisplayConfig(patch: Partial<ViewDisplayConfig>) {
    this.cancelInlineRename();
    if (this.activeCustomView) {
      const next: ViewDisplayConfig = {
        ...toJS(this.activeCustomView.display),
        ...patch,
      };
      this.customViews = this.customViews.map((v) =>
        v.id === this.activeCustomViewId ? { ...v, display: next } : v
      );
      this.saveAndSyncCustomViews();
    } else {
      const next: ViewDisplayConfig = {
        ...toJS(this.currentDisplay),
        ...patch,
      };
      this.viewConfigs.set(this.activeViewKey, next);
      this.saveAndSyncViewConfigs();
    }
    this.reconcileSelectionAndCursor();
  }

  toggleVisibleProperty(prop: VisibleProperty) {
    const current = this.currentDisplay.visibleProperties;
    const next = current.includes(prop)
      ? current.filter((p) => p !== prop)
      : [...current, prop];
    this.updateDisplayConfig({ visibleProperties: next });
  }

  resetDisplayConfig() {
    const defaultGroup: GroupByMode =
      this.activeView === 'triage' || this.activeView === 'backlog'
        ? 'priority'
        : 'status';
    this.updateDisplayConfig(createDefaultViewDisplay(defaultGroup));
    this.setRowDensity('comfortable');
    this.showToast('Reset display options to default', false);
  }

  setLayoutMode(mode: LayoutMode) {
    if (this.activeView === 'projects') {
      this.updateProjectsDisplay({ layoutMode: mode });
      return;
    }
    this.updateDisplayConfig({ layoutMode: mode });
  }

  toggleLayoutMode() {
    if (this.activeView === 'projects') {
      const next = this.currentProjectDisplay.layoutMode === 'list' ? 'board' : 'list';
      this.updateProjectsDisplay({ layoutMode: next });
      return;
    }
    this.setLayoutMode(this.layoutMode === 'list' ? 'board' : 'list');
  }

  setGroupBy(mode: GroupByMode) {
    this.updateDisplayConfig({ groupBy: mode });
  }

  // Projects Display Options, Filtering & Saved Project Views
  get activeSavedProjectView(): SavedProjectView | null {
    if (!this.activeSavedProjectViewId) return null;
    return (
      this.savedProjectViews.find((v) => v.id === this.activeSavedProjectViewId) ??
      null
    );
  }

  get currentProjectDisplay(): ProjectDisplayConfig {
    return this.activeSavedProjectView?.display ?? this.projectsDisplay;
  }

  get activeProjectFilters(): ProjectFilterRule[] {
    return this.activeSavedProjectView?.filters ?? this.projectAdHocFilters;
  }

  private persistProjectsDisplayState() {
    const plain = toJS(this.projectsDisplay);
    saveMetaValue('projectsDisplay', plain).catch((err) => {
      this.handlePersistError('project display options', err);
    });
  }

  private persistSavedProjectViewsState() {
    const plain = toJS(this.savedProjectViews);
    saveMetaValue('savedProjectViews', plain).catch((err) => {
      this.handlePersistError('saved project views', err);
    });
  }

  updateProjectsDisplay(patch: Partial<ProjectDisplayConfig>) {
    if (this.activeSavedProjectView) {
      const next: ProjectDisplayConfig = {
        ...toJS(this.activeSavedProjectView.display),
        ...patch,
      };
      this.savedProjectViews = this.savedProjectViews.map((v) =>
        v.id === this.activeSavedProjectViewId ? { ...v, display: next } : v
      );
      this.persistSavedProjectViewsState();
    } else {
      this.projectsDisplay = {
        ...toJS(this.projectsDisplay),
        ...patch,
      };
      this.persistProjectsDisplayState();
    }
  }

  resetProjectsDisplay() {
    this.updateProjectsDisplay(createDefaultProjectDisplay());
    this.showToast('Reset project display options', false);
  }

  toggleProjectVisibleProperty(prop: ProjectVisibleProperty) {
    const curr = this.currentProjectDisplay.visibleProperties;
    const next = curr.includes(prop)
      ? curr.filter((p) => p !== prop)
      : [...curr, prop];
    this.updateProjectsDisplay({ visibleProperties: next });
  }

  setProjectsSearchQuery(q: string) {
    this.projectsSearchQuery = q;
  }

  private setProjectFiltersList(next: ProjectFilterRule[]) {
    if (this.activeSavedProjectView) {
      this.savedProjectViews = this.savedProjectViews.map((v) =>
        v.id === this.activeSavedProjectViewId ? { ...v, filters: next } : v
      );
      this.persistSavedProjectViewsState();
    } else {
      this.projectAdHocFilters = next;
    }
  }

  addProjectFilter(rule: Omit<ProjectFilterRule, 'id'>) {
    const exists = this.activeProjectFilters.some(
      (r) =>
        r.field === rule.field &&
        r.operator === rule.operator &&
        r.value === rule.value
    );
    if (exists) return;
    const nextRule: ProjectFilterRule = {
      ...rule,
      id: `pflt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    };
    this.setProjectFiltersList([...this.activeProjectFilters, nextRule]);
  }

  toggleProjectFilterOperator(ruleId: string) {
    const next = this.activeProjectFilters.map((r) =>
      r.id === ruleId
        ? {
            ...r,
            operator: (r.operator === 'is' ? 'is_not' : 'is') as ProjectFilterRule['operator'],
          }
        : r
    );
    this.setProjectFiltersList(next);
  }

  removeProjectFilter(ruleId: string) {
    this.setProjectFiltersList(
      this.activeProjectFilters.filter((r) => r.id !== ruleId)
    );
  }

  clearProjectFilters() {
    this.projectsSearchQuery = '';
    this.setProjectFiltersList([]);
  }

  saveProjectView(name: string, color = '#5E6AD2'): SavedProjectView | null {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const view: SavedProjectView = {
      id: `pview_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      color,
      filters: toJS(this.activeProjectFilters),
      display: toJS(this.currentProjectDisplay),
      searchQuery: this.projectsSearchQuery.trim() || undefined,
      createdAt: Date.now(),
    };
    const wasAllProjects = this.activeSavedProjectViewId === null;
    this.savedProjectViews = [...this.savedProjectViews, view];
    this.activeSavedProjectViewId = view.id;
    if (wasAllProjects) {
      this.projectAdHocFilters = [];
    }
    this.persistSavedProjectViewsState();
    this.showToast(`Saved project view "${trimmed}"`, false);
    return view;
  }

  deleteProjectView(viewId: string) {
    const target = this.savedProjectViews.find((v) => v.id === viewId);
    if (!target) return;
    this.savedProjectViews = this.savedProjectViews.filter((v) => v.id !== viewId);
    if (this.activeSavedProjectViewId === viewId) {
      this.activeSavedProjectViewId = null;
    }
    this.persistSavedProjectViewsState();
    this.showToast(`Deleted project view "${target.name}"`, false);
  }

  applySavedProjectView(viewId: string | null) {
    this.activeSavedProjectViewId = viewId;
    if (viewId) {
      const target = this.savedProjectViews.find((v) => v.id === viewId);
      if (target) {
        this.projectsSearchQuery = target.searchQuery ?? '';
      }
    } else {
      this.projectsSearchQuery = '';
    }
  }

  private matchesProjectRule(project: Project, rule: ProjectFilterRule): boolean {
    let rawMatch = false;
    switch (rule.field) {
      case 'domain':
        rawMatch = (project.domainId ?? this.defaultDomainId) === rule.value;
        break;
      case 'status':
        rawMatch = project.status === rule.value;
        break;
      case 'priority':
        rawMatch = project.priority === rule.value;
        break;
      case 'health':
        rawMatch = (project.health ?? 'none') === rule.value;
        break;
      case 'label':
        rawMatch =
          rule.value === 'none'
            ? project.labels.length === 0
            : project.labels.includes(rule.value);
        break;
      case 'targetDate': {
        const now = new Date();
        const startOfToday = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate()
        ).getTime();
        switch (rule.value) {
          case 'overdue':
            rawMatch =
              project.targetDate !== null &&
              !isProjectTerminalCategory(this.getProjectStatusCategory(project.status)) &&
              project.targetDate < startOfToday;
            break;
          case 'has_date':
            rawMatch = project.targetDate !== null;
            break;
          case 'no_date':
            rawMatch = project.targetDate === null;
            break;
        }
        break;
      }
      case 'milestones':
        rawMatch =
          rule.value === 'has_milestones'
            ? project.milestones.length > 0
            : rule.value === 'no_milestones'
              ? project.milestones.length === 0
              : project.milestones.some((m) => !m.completed);
        break;
      case 'archived':
        rawMatch = rule.value === 'true' ? Boolean(project.archived) : !project.archived;
        break;
    }
    return rule.operator === 'is' ? rawMatch : !rawMatch;
  }

  get filteredProjects(): Project[] {
    const display = this.currentProjectDisplay;
    const rules = this.activeProjectFilters;
    const q = this.projectsSearchQuery.trim().toLowerCase();
    const hasExplicitArchivedFilter = rules.some((r) => r.field === 'archived');

    const isByField = new Map<ProjectFilterField, ProjectFilterRule[]>();
    const isNotRules: ProjectFilterRule[] = [];
    for (const r of rules) {
      if (r.operator === 'is') {
        const list = isByField.get(r.field);
        if (list) list.push(r);
        else isByField.set(r.field, [r]);
      } else {
        isNotRules.push(r);
      }
    }

    const matched = this.projects.filter((project) => {
      if (
        this.activeDomainId &&
        this.activeView === 'projects' &&
        (project.domainId ?? this.defaultDomainId) !== this.activeDomainId
      ) {
        return false;
      }
      if (!display.showArchived && !hasExplicitArchivedFilter && project.archived) {
        return false;
      }
      if (q) {
        const hitName = project.name.toLowerCase().includes(q);
        const hitDesc = project.description.toLowerCase().includes(q);
        if (!hitName && !hitDesc) return false;
      }
      for (const fieldRules of isByField.values()) {
        if (!fieldRules.some((r) => this.matchesProjectRule(project, r))) return false;
      }
      for (const r of isNotRules) {
        if (!this.matchesProjectRule(project, r)) return false;
      }
      return true;
    });

    const dir = display.sortDirection === 'asc' ? 1 : -1;
    if (display.sortBy !== 'manual') {
      matched.sort((a, b) => {
        let cmp = 0;
        switch (display.sortBy) {
          case 'status': {
            const rank = new Map(
              this.orderedProjectStatuses.map((st, idx) => [st.id, idx])
            );
            cmp =
              (rank.get(a.status) ?? 999) -
              (rank.get(b.status) ?? 999);
            break;
          }
          case 'priority':
            cmp =
              PRIORITY_META[b.priority].weight -
              PRIORITY_META[a.priority].weight;
            break;
          case 'targetDate':
            if (a.targetDate === null && b.targetDate === null) cmp = 0;
            else if (a.targetDate === null) return 1;
            else if (b.targetDate === null) return -1;
            else cmp = a.targetDate - b.targetDate;
            break;
          case 'name':
            cmp = a.name.localeCompare(b.name);
            break;
        }
        return cmp !== 0 ? cmp * dir : a.name.localeCompare(b.name);
      });
    }

    return matched;
  }

  get groupedProjects(): {
    key: string;
    label: string;
    color?: string;
    projects: Project[];
    defaults: CreateProjectDefaults;
  }[] {
    const display = this.currentProjectDisplay;
    const list = this.filteredProjects;
    if (display.groupBy === 'none') {
      return [
        {
          key: 'all',
          label: 'Projects',
          projects: list,
          defaults: {},
        },
      ];
    }

    const groups: {
      key: string;
      label: string;
      color?: string;
      projects: Project[];
      defaults: CreateProjectDefaults;
    }[] = [];

    if (display.groupBy === 'status') {
      for (const s of this.orderedProjectStatuses) {
        groups.push({
          key: `status:${s.id}`,
          label: s.name,
          color: s.color,
          projects: list.filter((p) => p.status === s.id),
          defaults: { status: s.id },
        });
      }
    } else if (display.groupBy === 'priority') {
      for (const pr of PRIORITY_ORDER) {
        groups.push({
          key: `priority:${pr}`,
          label: PRIORITY_META[pr].label,
          projects: list.filter((p) => p.priority === pr),
          defaults: { priority: pr },
        });
      }
    } else if (display.groupBy === 'health') {
      const order: (ProjectHealth | 'none')[] = [
        'on_track',
        'at_risk',
        'off_track',
        'none',
      ];
      for (const h of order) {
        groups.push({
          key: `health:${h}`,
          label: h === 'none' ? 'No update' : PROJECT_HEALTH_META[h].label,
          color: h === 'none' ? '#8B8E98' : PROJECT_HEALTH_META[h].color,
          projects: list.filter((p) => (p.health ?? 'none') === h),
          defaults: { health: h === 'none' ? null : h },
        });
      }
    } else if (display.groupBy === 'labelGroup') {
      const grpId =
        display.groupByLabelGroupId ?? this.projectLabelGroups[0]?.id ?? null;
      const groupLabels = grpId
        ? this.projectLabels.filter((l) => l.groupId === grpId)
        : this.projectLabels;
      const groupLabelIds = new Set(groupLabels.map((l) => l.id));

      for (const lbl of groupLabels) {
        groups.push({
          key: `label:${lbl.id}`,
          label: lbl.name,
          color: lbl.color,
          projects: list.filter((p) => p.labels.includes(lbl.id)),
          defaults: { labels: [lbl.id] },
        });
      }
      groups.push({
        key: 'label:none',
        label: grpId ? 'No label in group' : 'No project label',
        projects: list.filter((p) => !p.labels.some((id) => groupLabelIds.has(id))),
        defaults: {},
      });
    } else if (display.groupBy === 'domain') {
      for (const d of this.orderedDomains) {
        groups.push({
          key: `domain:${d.id}`,
          label: d.name,
          color: d.color,
          projects: list.filter((p) => (p.domainId ?? this.defaultDomainId) === d.id),
          defaults: { domainId: d.id },
        });
      }
    }

    return display.showEmptyGroups
      ? groups
      : groups.filter((g) => g.projects.length > 0);
  }

  // Tokenized Filters & Saved Custom Views
  setSearchQuery(q: string) {
    this.searchQuery = q;
    this.reconcileSelectionAndCursor();
  }

  addFilterRule(rule: Omit<FilterRule, 'id'>) {
    const existing = this.activeFilters.find(
      (r) =>
        r.field === rule.field &&
        r.operator === rule.operator &&
        r.value === rule.value
    );
    if (existing) return;

    const nextRule: FilterRule = {
      ...rule,
      id: `flt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    };
    const nextFilters = [...this.activeFilters, nextRule];
    this.setFiltersList(nextFilters);
  }

  toggleFilterOperator(ruleId: string) {
    const nextFilters = this.activeFilters.map((r) =>
      r.id === ruleId
        ? { ...r, operator: (r.operator === 'is' ? 'is_not' : 'is') as FilterRule['operator'] }
        : r
    );
    this.setFiltersList(nextFilters);
  }

  removeFilterRule(ruleId: string) {
    const nextFilters = this.activeFilters.filter((r) => r.id !== ruleId);
    this.setFiltersList(nextFilters);
  }

  private setFiltersList(nextFilters: FilterRule[]) {
    if (this.activeCustomView) {
      this.customViews = this.customViews.map((v) =>
        v.id === this.activeCustomViewId ? { ...v, filters: nextFilters } : v
      );
      this.saveAndSyncCustomViews();
    } else {
      this.adHocFilters = nextFilters;
    }
    this.reconcileSelectionAndCursor();
  }

  clearFilters() {
    this.searchQuery = '';
    this.setFiltersList([]);
  }

  saveCurrentAsCustomView(name: string, color = '#5E6AD2'): CustomView | null {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const view: CustomView = {
      id: `view_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      color,
      filters: toJS(this.activeFilters),
      display: toJS(this.currentDisplay),
      createdAt: Date.now(),
    };
    this.customViews = [...this.customViews, view];
    this.saveAndSyncCustomViews();
    this.setView('custom', view.id);
    this.showToast(`Saved view "${trimmed}"`, false);
    return view;
  }

  deleteCustomView(viewId: string) {
    const target = this.customViews.find((v) => v.id === viewId);
    if (!target) return;

    const previousCustomViews = toJS(this.customViews);
    const previousActiveView = {
      activeView: this.activeView,
      activeProjectId: this.activeProjectId,
      activeCustomViewId: this.activeCustomViewId,
    };

    this.customViews = this.customViews.filter((v) => v.id !== viewId);
    if (this.isFavorited('customView', viewId)) {
      this.favorites = this.favorites.filter(
        (f) => !(f.kind === 'customView' && f.id === viewId)
      );
      this.saveAndSyncFavorites();
    }
    if (this.activeView === 'custom' && this.activeCustomViewId === viewId) {
      this.setView('all');
    }

    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `Deleted view "${target.name}"`,
        previousIssues: [],
        previousCustomViews,
        previousActiveView,
      },
    ];
    this.saveAndSyncCustomViews();
    this.showToast(`Deleted view "${target.name}"`, true);
  }

  renameCustomView(viewId: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    this.customViews = this.customViews.map((v) =>
      v.id === viewId ? { ...v, name: trimmed } : v
    );
    this.viewRenameTargetId = null;
    this.saveAndSyncCustomViews();
    this.showToast(`Renamed view to "${trimmed}"`, false);
  }

  duplicateCustomView(viewId: string): CustomView | null {
    const source = this.customViews.find((v) => v.id === viewId);
    if (!source) return null;
    const copy: CustomView = {
      id: `view_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: `${source.name} copy`,
      color: source.color,
      filters: toJS(source.filters).map((f) => ({
        ...f,
        id: `flt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      })),
      display: toJS(source.display),
      createdAt: Date.now(),
    };
    this.customViews = [...this.customViews, copy];
    this.saveAndSyncCustomViews();
    this.setView('custom', copy.id);
    this.showToast(`Duplicated view "${source.name}"`, false);
    return copy;
  }

  startRenameCustomView(viewId: string | null) {
    this.viewRenameTargetId = viewId;
  }

  toggleGroup(groupKey: string) {
    if (this.collapsedGroups.has(groupKey)) this.collapsedGroups.delete(groupKey);
    else this.collapsedGroups.add(groupKey);
    this.reconcileSelectionAndCursor();
  }

  toggleParentExpanded(parentId: string) {
    if (this.expandedParentIds.has(parentId)) {
      this.expandedParentIds.delete(parentId);
    } else {
      this.expandedParentIds.add(parentId);
    }
    this.reconcileSelectionAndCursor();
  }

  setParentExpanded(parentId: string, expanded: boolean) {
    if (expanded) {
      if (this.expandedParentIds.has(parentId)) return;
      this.expandedParentIds.add(parentId);
    } else {
      if (!this.expandedParentIds.has(parentId)) return;
      this.expandedParentIds.delete(parentId);
    }
    this.reconcileSelectionAndCursor();
  }

  toggleParentCollapsed(parentId: string) {
    this.toggleParentExpanded(parentId);
  }

  setParentCollapsed(parentId: string, collapsed: boolean) {
    this.setParentExpanded(parentId, !collapsed);
  }

  setHideCompletedSubIssues(hide: boolean) {
    this.hideCompletedSubIssues = hide;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          'cadence_hide_completed_subissues',
          hide ? 'true' : 'false'
        );
      } catch {
        // Ignore
      }
    }
  }

  setSubIssueOrder(order: SubIssueSortOrder) {
    this.subIssueOrder = order;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('cadence_subissue_order', order);
      } catch {
        // Ignore
      }
    }
  }

  isFavorited(kind: FavoriteItem['kind'], id: string): boolean {
    return this.favorites.some((f) => f.kind === kind && f.id === id);
  }

  toggleFavorite(kind: FavoriteItem['kind'], id: string) {
    const exists = this.isFavorited(kind, id);
    if (exists) {
      this.favorites = this.favorites.filter(
        (f) => !(f.kind === kind && f.id === id)
      );
      this.showToast('Removed from Favorites', false);
    } else {
      this.favorites = [...this.favorites, { kind, id }];
      this.showToast('Added to Favorites', false);
    }
    this.saveAndSyncFavorites();
  }

  toggleSidebar() {
    this.setSidebarCollapsed(!this.sidebarCollapsed);
  }

  setSidebarCollapsed(collapsed: boolean) {
    this.sidebarCollapsed = collapsed;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          'cadence_sidebar_collapsed',
          collapsed ? 'true' : 'false'
        );
      } catch {
        // Ignore storage restrictions
      }
    }
  }

  setRowDensity(density: RowDensity) {
    this.rowDensity = density;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('cadence_row_density', density);
      } catch {
        // Ignore storage restrictions
      }
    }
  }

  toggleRowDensity() {
    this.setRowDensity(
      this.rowDensity === 'comfortable' ? 'compact' : 'comfortable'
    );
  }

  canSetParent(childId: string, candidateParentId: string | null): boolean {
    if (candidateParentId === null) return true;
    if (childId === candidateParentId) return false;
    const visited = new Set<string>();
    let curId: string | null = candidateParentId;
    while (curId) {
      if (curId === childId) return false;
      if (visited.has(curId)) return false;
      visited.add(curId);
      curId = this.issuesById.get(curId)?.parentId ?? null;
    }
    return true;
  }

  setParentIssue(childIds: string[], parentId: string | null) {
    if (childIds.length === 0) return;
    if (parentId !== null && !this.issuesById.has(parentId)) return;

    const validIds = childIds.filter((id) => this.canSetParent(id, parentId));
    if (validIds.length === 0) {
      this.showToast('Cannot link an issue to itself or a descendant', false);
      return;
    }

    const now = Date.now();
    const previousIssues: IssueData[] = [];
    let mutated = 0;

    for (const id of validIds) {
      const issue = this.issuesById.get(id);
      if (!issue || issue.parentId === parentId) continue;
      previousIssues.push(issue.toJSON());
      const prevParent = issue.parentId;
      issue.parentId = parentId;
      issue.notes.push({
        id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
        body:
          parentId === null
            ? `Detached from parent ${prevParent ?? ''}`.trim()
            : `Linked as sub-issue of ${parentId}`,
        createdAt: now,
        kind: 'activity',
      });
      issue.updatedAt = now;
      this.dirtyQueue.set(issue.id, issue.toJSON());
      mutated++;
    }

    if (mutated === 0) return;
    if (parentId) {
      this.expandedParentIds.add(parentId);
    }

    const label =
      parentId === null ? 'Removed parent issue' : `Linked to ${parentId}`;
    this.undoStack = [
      ...this.undoStack.slice(-24),
      { label, previousIssues },
    ];
    this.reconcileSelectionAndCursor();
    this.scheduleFlush();
    this.showToast(
      `${label} · ${mutated === 1 ? validIds[0] : `${mutated} issues`}`,
      true
    );
  }

  focusIssue(id: string) {
    if (this.editingIssueId || this.hasOverlayOpen) return;
    this.activeIssueId = id;
  }

  focusProjectRow(id: string) {
    if (this.hasOverlayOpen) return;
    this.activeProjectCursorId = id;
  }

  openIssueDetail(id: string) {
    this.cancelInlineRename();
    this.activeIssueId = id;
    this.openIssueId = id;
  }

  closeIssueDetail() {
    this.openIssueId = null;
  }

  moveCursor(delta: -1 | 1) {
    this.inputMode = 'keyboard';

    if (this.activeView === 'projects' && !this.openIssueId) {
      const list = this.projects;
      if (list.length === 0) return;
      const idx = list.findIndex((p) => p.id === this.activeProjectCursorId);
      if (idx === -1) {
        this.activeProjectCursorId = list[0].id;
        return;
      }
      const nextIdx = Math.max(0, Math.min(list.length - 1, idx + delta));
      this.activeProjectCursorId = list[nextIdx].id;
      return;
    }

    const visible = this.visualOrderedIds;
    if (visible.length === 0) return;

    if (this.openIssueId) {
      const idx = visible.indexOf(this.openIssueId);
      if (idx === -1) return;
      const nextIdx = Math.max(0, Math.min(visible.length - 1, idx + delta));
      const nextId = visible[nextIdx];
      if (nextId) {
        this.openIssueId = nextId;
        this.activeIssueId = nextId;
      }
      return;
    }

    if (!this.activeIssueId) {
      this.activeIssueId = visible[0];
      this.selectionAnchorId = visible[0];
      return;
    }
    const idx = visible.indexOf(this.activeIssueId);
    if (idx === -1) {
      this.activeIssueId = visible[0];
      this.selectionAnchorId = visible[0];
      return;
    }
    const nextIdx = Math.max(0, Math.min(visible.length - 1, idx + delta));
    this.activeIssueId = visible[nextIdx];
    if (this.selectedIds.size === 0) {
      this.selectionAnchorId = this.activeIssueId;
    }
  }

  // Contiguous Bulk Selection (X, Shift+J/K, Shift+Click, Cmd+A)
  toggleSelect(id: string) {
    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id);
    } else {
      this.selectedIds.add(id);
      this.selectionAnchorId = id;
    }
  }

  toggleSelectActive() {
    if (!this.activeIssueId) return;
    this.toggleSelect(this.activeIssueId);
  }

  extendSelection(delta: -1 | 1) {
    this.inputMode = 'keyboard';
    const visible = this.visualOrderedIds;
    if (visible.length === 0) return;

    const currentId = this.activeIssueId ?? visible[0];
    if (!this.selectionAnchorId || !visible.includes(this.selectionAnchorId)) {
      this.selectionAnchorId = currentId;
    }

    const curIdx = Math.max(0, visible.indexOf(currentId));
    const nextIdx = Math.max(0, Math.min(visible.length - 1, curIdx + delta));
    const nextId = visible[nextIdx];
    this.activeIssueId = nextId;

    const anchorIdx = visible.indexOf(this.selectionAnchorId);
    const start = Math.min(anchorIdx, nextIdx);
    const end = Math.max(anchorIdx, nextIdx);

    this.selectedIds.clear();
    for (let i = start; i <= end; i++) {
      this.selectedIds.add(visible[i]);
    }
  }

  selectRangeTo(targetId: string) {
    const visible = this.visualOrderedIds;
    const targetIdx = visible.indexOf(targetId);
    if (targetIdx === -1) return;

    const anchor =
      this.selectionAnchorId && visible.includes(this.selectionAnchorId)
        ? this.selectionAnchorId
        : this.activeIssueId && visible.includes(this.activeIssueId)
          ? this.activeIssueId
          : targetId;

    this.selectionAnchorId = anchor;
    this.activeIssueId = targetId;

    const anchorIdx = visible.indexOf(anchor);
    const start = Math.min(anchorIdx, targetIdx);
    const end = Math.max(anchorIdx, targetIdx);

    this.selectedIds.clear();
    for (let i = start; i <= end; i++) {
      this.selectedIds.add(visible[i]);
    }
  }

  selectAllVisible() {
    const visible = this.visualOrderedIds;
    if (visible.length === 0) return;
    this.selectedIds.clear();
    for (const id of visible) {
      this.selectedIds.add(id);
    }
    this.selectionAnchorId = visible[0];
    this.showToast(`Selected ${visible.length} visible issues`, false);
  }

  clearSelection() {
    this.selectedIds.clear();
    this.selectionAnchorId = this.activeIssueId;
  }

  // Fractional Midpoint sortOrder Reordering (O(1))
  reorderIssues(
    draggedIds: string[],
    targetIssueId: string | null,
    position: 'before' | 'after' | 'end',
    targetStatus?: IssueStatus
  ) {
    const validIds = draggedIds.filter((id) => this.issuesById.has(id));
    if (validIds.length === 0) return;

    const draggedSet = new Set(validIds);
    // Preserve visual order of dragged items
    const orderedDragIds = this.visualOrderedIds.filter((id) => draggedSet.has(id));
    const finalDragIds = orderedDragIds.length > 0 ? orderedDragIds : validIds;

    const nestedListMode =
      targetStatus === undefined &&
      this.layoutMode === 'list' &&
      this.groupBy === 'none' &&
      this.subIssueMode === 'nested';

    const filteredList = this.filteredIssues;
    const filteredIdSet = new Set(filteredList.map((i) => i.id));
    const anchorIssue = this.issuesById.get(finalDragIds[0]);
    const isAnchorNested = Boolean(
      nestedListMode &&
        anchorIssue?.parentId &&
        filteredIdSet.has(anchorIssue.parentId)
    );

    // Determine ordered sibling pool in the target column (Board) or scoped hierarchy level
    const pool = filteredList.filter((issue) => {
      if (draggedSet.has(issue.id)) return false;
      if (targetStatus !== undefined) return issue.status === targetStatus;
      if (nestedListMode) {
        if (isAnchorNested) {
          return issue.parentId === anchorIssue!.parentId;
        }
        return !issue.parentId || !filteredIdSet.has(issue.parentId);
      }
      return true;
    });

    // Map drop targets onto valid sibling boundaries in nested list mode
    let effectiveTargetId = targetIssueId;
    let effectivePosition = position;
    if (nestedListMode && targetIssueId && !draggedSet.has(targetIssueId)) {
      if (isAnchorNested) {
        if (targetIssueId === anchorIssue!.parentId) {
          effectiveTargetId = pool[0]?.id ?? null;
          effectivePosition = 'before';
        } else {
          const targetObj = this.issuesById.get(targetIssueId);
          if (targetObj?.parentId !== anchorIssue!.parentId) {
            return;
          }
        }
      } else {
        let cur = this.issuesById.get(targetIssueId) ?? null;
        const guard = new Set<string>();
        while (
          cur &&
          cur.parentId &&
          filteredIdSet.has(cur.parentId) &&
          !guard.has(cur.id)
        ) {
          guard.add(cur.id);
          cur = this.issuesById.get(cur.parentId) ?? null;
        }
        if (cur && cur.id !== targetIssueId) {
          effectiveTargetId = cur.id;
          effectivePosition = 'after';
        }
      }
    }

    const now = Date.now();
    const previousIssues: IssueData[] = [];
    const seenUndoIds = new Set<string>();
    const switchedToManual = this.sortBy !== 'manual';

    // If board/list wasn't in Manual order, normalize pool's sortOrder in current visual order
    // before computing midpoint, and auto-switch sortBy -> 'manual' so dropped position sticks
    if (switchedToManual) {
      for (let i = 0; i < pool.length; i++) {
        const sibling = pool[i];
        if (!seenUndoIds.has(sibling.id)) {
          previousIssues.push(sibling.toJSON());
          seenUndoIds.add(sibling.id);
        }
        sibling.sortOrder = (i + 1) * 1000;
        this.dirtyQueue.set(sibling.id, sibling.toJSON());
      }
      this.updateDisplayConfig({ sortBy: 'manual' });
    }

    let prevOrder: number | null = null;
    let nextOrder: number | null = null;

    if (effectiveTargetId && !draggedSet.has(effectiveTargetId)) {
      const idx = pool.findIndex((i) => i.id === effectiveTargetId);
      if (idx !== -1) {
        if (effectivePosition === 'before') {
          prevOrder = idx > 0 ? pool[idx - 1].sortOrder : null;
          nextOrder = pool[idx].sortOrder;
        } else {
          prevOrder = pool[idx].sortOrder;
          nextOrder = idx < pool.length - 1 ? pool[idx + 1].sortOrder : null;
        }
      }
    }

    if (prevOrder === null && nextOrder === null) {
      if (position === 'before' && pool.length > 0) {
        nextOrder = pool[0].sortOrder;
      } else if (pool.length > 0) {
        prevOrder = pool[pool.length - 1].sortOrder;
      }
    }

    const newOrders: number[] = [];

    if (prevOrder !== null && nextOrder !== null) {
      const step = (nextOrder - prevOrder) / (finalDragIds.length + 1);
      for (let i = 0; i < finalDragIds.length; i++) {
        newOrders.push(prevOrder + step * (i + 1));
      }
    } else if (nextOrder !== null) {
      for (let i = 0; i < finalDragIds.length; i++) {
        newOrders.push(nextOrder - (finalDragIds.length - i) * 1000);
      }
    } else if (prevOrder !== null) {
      for (let i = 0; i < finalDragIds.length; i++) {
        newOrders.push(prevOrder + (i + 1) * 1000);
      }
    } else {
      for (let i = 0; i < finalDragIds.length; i++) {
        newOrders.push((i + 1) * 1000);
      }
    }

    let mutated = 0;
    for (let i = 0; i < finalDragIds.length; i++) {
      const issue = this.issuesById.get(finalDragIds[i]);
      if (!issue) continue;
      if (!seenUndoIds.has(issue.id)) {
        previousIssues.push(issue.toJSON());
        seenUndoIds.add(issue.id);
      }
      issue.sortOrder = newOrders[i];
      if (targetStatus !== undefined && issue.status !== targetStatus) {
        issue.notes.push({
          id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
          body: `Moved from ${this.getStatusDef(issue.status).name} to ${this.getStatusDef(targetStatus).name}`,
          createdAt: now,
          kind: 'activity',
        });
        issue.status = targetStatus;
      }
      issue.updatedAt = now;
      this.dirtyQueue.set(issue.id, issue.toJSON());
      mutated++;
    }

    if (mutated === 0) return;

    const baseLabel =
      targetStatus !== undefined
        ? `Moved to ${this.getStatusDef(targetStatus).name}`
        : `Reordered ${finalDragIds.length === 1 ? finalDragIds[0] : `${finalDragIds.length} issues`}`;
    const label = switchedToManual
      ? `${baseLabel} · switched to Manual order`
      : baseLabel;

    this.undoStack = [
      ...this.undoStack.slice(-24),
      { label, previousIssues },
    ];
    this.reconcileSelectionAndCursor();
    this.scheduleFlush();
    this.showToast(label, true);
  }

  nudgeActiveIssues(direction: -1 | 1, extreme = false, explicitIds?: string[]) {
    if (this.layoutMode === 'list' && !this.canManualReorderList) {
      this.showToast(
        'Switch to No grouping (⇧V) or Board view to reorder',
        false
      );
      return;
    }

    const targets =
      explicitIds && explicitIds.length > 0
        ? explicitIds
        : this.selectedIds.size > 0
          ? Array.from(this.selectedIds)
          : this.activeIssueId
            ? [this.activeIssueId]
            : [];
    if (targets.length === 0) return;

    const anchorId =
      explicitIds && explicitIds.length > 0
        ? explicitIds[0]
        : this.activeIssueId ?? targets[0];
    const anchor = this.issuesById.get(anchorId);
    if (!anchor) return;

    const targetStatus =
      this.layoutMode === 'board' ? anchor.status : undefined;

    const filteredList = this.filteredIssues;
    const filteredIdSet = new Set(filteredList.map((i) => i.id));
    const nestedListMode =
      targetStatus === undefined &&
      this.layoutMode === 'list' &&
      this.groupBy === 'none' &&
      this.subIssueMode === 'nested';
    const isAnchorNested = Boolean(
      nestedListMode && anchor.parentId && filteredIdSet.has(anchor.parentId)
    );

    const columnPool = filteredList.filter((i) => {
      if (targetStatus !== undefined) return i.status === targetStatus;
      if (nestedListMode) {
        if (isAnchorNested) return i.parentId === anchor.parentId;
        return !i.parentId || !filteredIdSet.has(i.parentId);
      }
      return true;
    });
    const draggedSet = new Set(targets);
    const remaining = columnPool.filter((i) => !draggedSet.has(i.id));
    if (remaining.length === 0) return;

    if (extreme) {
      const target = direction === -1 ? remaining[0] : remaining[remaining.length - 1];
      this.reorderIssues(
        targets,
        target.id,
        direction === -1 ? 'before' : 'after',
        targetStatus
      );
      return;
    }

    // Find immediate neighbor in current columnPool
    const orderedDrag = columnPool.filter((i) => draggedSet.has(i.id));
    if (orderedDrag.length === 0) return;

    if (direction === -1) {
      const firstIdx = columnPool.findIndex((i) => i.id === orderedDrag[0].id);
      if (firstIdx <= 0) return;
      const prevNeighbor = columnPool[firstIdx - 1];
      this.reorderIssues(targets, prevNeighbor.id, 'before', targetStatus);
    } else {
      const lastIdx = columnPool.findIndex(
        (i) => i.id === orderedDrag[orderedDrag.length - 1].id
      );
      if (lastIdx === -1 || lastIdx >= columnPool.length - 1) return;
      const nextNeighbor = columnPool[lastIdx + 1];
      this.reorderIssues(targets, nextNeighbor.id, 'after', targetStatus);
    }
  }

  // Bulk-aware inline picker
  openPicker(
    mode: Exclude<PickerMode, null>,
    inlineId: string | null = null,
    anchor: { top: number; left: number; right: number; bottom: number } | null = null
  ) {
    this.contextMenu = null;
    this.projectTargetId = null;
    this.pickerAnchor = anchor
      ? {
          top: anchor.top,
          left: anchor.left,
          right: anchor.right,
          bottom: anchor.bottom,
        }
      : null;
    if (
      mode === 'projectStatus' ||
      mode === 'projectPriority' ||
      mode === 'projectTargetDate' ||
      mode === 'projectLabels'
    ) {
      this.projectTargetId = inlineId;
      this.inlineTargetId = null;
      this.pickerMode = mode;
      return;
    }

    if (inlineId && this.selectedIds.size > 1 && this.selectedIds.has(inlineId)) {
      this.inlineTargetId = null;
    } else {
      this.inlineTargetId = inlineId;
    }
    this.pickerMode = mode;
  }

  closePicker() {
    this.pickerMode = null;
    this.inlineTargetId = null;
    this.projectTargetId = null;
    this.pickerAnchor = null;
  }

  openContextMenu(state: ContextMenuState) {
    this.cancelInlineRename();
    if (state.kind === 'issue') {
      this.activeIssueId = state.issueId;
      if (!this.selectedIds.has(state.issueId) && this.selectedIds.size > 0) {
        this.selectedIds.clear();
        this.selectionAnchorId = state.issueId;
      }
    } else if (state.kind === 'project') {
      this.activeProjectCursorId = state.projectId;
    }
    this.contextMenu = state;
  }

  closeContextMenu() {
    this.contextMenu = null;
  }

  setCommandPaletteOpen(open: boolean) {
    this.isCommandPaletteOpen = open;
  }

  toggleCommandPalette() {
    this.isCommandPaletteOpen = !this.isCommandPaletteOpen;
  }

  setQuickCreateOpen(
    open: boolean,
    defaultsOrStatus: IssueStatus | QuickCreateDefaults | null = null
  ) {
    this.isQuickCreateOpen = open;
    if (!open) {
      this.quickCreateDefaultStatus = null;
      this.quickCreateDefaults = null;
      return;
    }
    if (typeof defaultsOrStatus === 'string') {
      this.quickCreateDefaultStatus = defaultsOrStatus;
      this.quickCreateDefaults = { status: defaultsOrStatus };
    } else if (defaultsOrStatus && typeof defaultsOrStatus === 'object') {
      this.quickCreateDefaultStatus = defaultsOrStatus.status ?? null;
      this.quickCreateDefaults = { ...defaultsOrStatus };
    } else {
      this.quickCreateDefaultStatus = null;
      this.quickCreateDefaults = null;
    }
  }

  setShortcutHelpOpen(open: boolean) {
    this.isShortcutHelpOpen = open;
  }

  setLabelManagerOpen(open: boolean, scope?: LabelScope) {
    this.isLabelManagerOpen = open;
    if (scope) {
      this.labelManagerScope = scope;
    }
  }

  setStatusManagerOpen(open: boolean) {
    this.isStatusManagerOpen = open;
  }

  setTemplateManagerOpen(open: boolean, tab?: 'issue' | 'project') {
    this.isTemplateManagerOpen = open;
    if (tab) {
      this.templateManagerTab = tab;
    }
  }

  setTemplatePickerMode(mode: 'issue' | 'project' | null) {
    this.templatePickerMode = mode;
  }

  openSettings(tab: 'domains' | 'statuses' | 'labels' | 'templates' | 'sync' = 'statuses') {
    this.settingsTab = tab;
    this.isSettingsOpen = true;
  }

  setSettingsTab(tab: 'domains' | 'statuses' | 'labels' | 'templates' | 'sync') {
    this.settingsTab = tab;
  }

  closeSettings() {
    this.isSettingsOpen = false;
  }

  openQuickCreateWithTemplate(templateId: string) {
    this.quickCreateTemplateId = templateId;
    this.isQuickCreateOpen = true;
  }

  openCreateProjectWithTemplate(templateId: string) {
    this.createProjectTemplateId = templateId;
    this.isCreateProjectOpen = true;
  }

  clearQuickCreateTemplate() {
    this.quickCreateTemplateId = null;
  }

  clearCreateProjectTemplate() {
    this.createProjectTemplateId = null;
  }

  setCreateProjectOpen(open: boolean) {
    this.isCreateProjectOpen = open;
    if (!open) {
      this.createProjectDefaults = null;
      this.createProjectTemplateId = null;
    }
  }

  private saveAndSyncTemplates() {
    const plainIssue = toJS(this.issueTemplates);
    const plainProject = toJS(this.projectTemplates);
    persistIssueTemplates(plainIssue).catch((err) => {
      this.handlePersistError('issue templates', err);
    });
    persistProjectTemplates(plainProject).catch((err) => {
      this.handlePersistError('project templates', err);
    });
    this.syncChannel.post({
      type: 'SYNC_TEMPLATES',
      issueTemplates: plainIssue,
      projectTemplates: plainProject,
      senderId: TAB_SENDER_ID,
    });
    this.scheduleFolderAutoSync();
  }

  upsertIssueTemplate(input: Omit<IssueTemplate, 'id' | 'updatedAt'> & { id?: string }): IssueTemplate {
    const id =
      input.id ??
      `itpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const next = normalizeIssueTemplate({
      ...input,
      id,
      updatedAt: Date.now(),
    });
    const exists = this.issueTemplates.some((t) => t.id === id);
    this.issueTemplates = exists
      ? this.issueTemplates.map((t) => (t.id === id ? next : t))
      : [...this.issueTemplates, next];
    this.saveAndSyncTemplates();
    this.showToast(
      exists ? `Updated template "${next.name}"` : `Created template "${next.name}"`,
      false
    );
    return next;
  }

  duplicateIssueTemplate(id: string): IssueTemplate | null {
    const src = this.issueTemplates.find((t) => t.id === id);
    if (!src) return null;
    return this.upsertIssueTemplate({
      ...toJS(src),
      id: undefined,
      name: `${src.name} (Copy)`,
      subIssues: src.subIssues.map((s) => ({
        ...toJS(s),
        id: `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      })),
    });
  }

  deleteIssueTemplate(id: string) {
    const target = this.issueTemplates.find((t) => t.id === id);
    if (!target) return;
    this.issueTemplates = this.issueTemplates.filter((t) => t.id !== id);
    this.saveAndSyncTemplates();
    this.showToast(`Deleted template "${target.name}"`, false);
  }

  saveIssueAsTemplate(issueId: string, customName?: string): IssueTemplate | null {
    const issue = this.issuesById.get(issueId);
    if (!issue) return null;
    const childStubs = issue.subIssues.map((child, idx) => ({
      id: `st_${Date.now().toString(36)}_${idx}`,
      title: child.title,
      status: child.status,
      priority: child.priority,
      estimate: child.estimate,
    }));
    const tpl = this.upsertIssueTemplate({
      name: customName?.trim() || `${issue.title.slice(0, 40)} template`,
      domainId: issue.domainId,
      description: issue.description,
      status: issue.status,
      priority: issue.priority,
      projectId: issue.projectId,
      labels: [...issue.labels],
      estimate: issue.estimate,
      focused: issue.focused || undefined,
      subIssues: childStubs,
    });
    return tpl;
  }

  upsertProjectTemplate(
    input: Omit<ProjectTemplate, 'id' | 'updatedAt'> & { id?: string }
  ): ProjectTemplate {
    const id =
      input.id ??
      `ptpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const next = normalizeProjectTemplate({
      ...input,
      id,
      updatedAt: Date.now(),
    });
    const exists = this.projectTemplates.some((t) => t.id === id);
    this.projectTemplates = exists
      ? this.projectTemplates.map((t) => (t.id === id ? next : t))
      : [...this.projectTemplates, next];
    this.saveAndSyncTemplates();
    this.showToast(
      exists ? `Updated project template "${next.name}"` : `Created project template "${next.name}"`,
      false
    );
    return next;
  }

  duplicateProjectTemplate(id: string): ProjectTemplate | null {
    const src = this.projectTemplates.find((t) => t.id === id);
    if (!src) return null;
    return this.upsertProjectTemplate({
      ...toJS(src),
      id: undefined,
      name: `${src.name} (Copy)`,
      milestones: src.milestones.map((m, idx) => ({
        ...toJS(m),
        id: `pms_${Date.now().toString(36)}_${idx}`,
      })),
      starterIssues: src.starterIssues.map((s, idx) => ({
        ...toJS(s),
        id: `psi_${Date.now().toString(36)}_${idx}`,
      })),
    });
  }

  deleteProjectTemplate(id: string) {
    const target = this.projectTemplates.find((t) => t.id === id);
    if (!target) return;
    this.projectTemplates = this.projectTemplates.filter((t) => t.id !== id);
    this.saveAndSyncTemplates();
    this.showToast(`Deleted project template "${target.name}"`, false);
  }

  saveProjectAsTemplate(projectId: string, customName?: string): ProjectTemplate | null {
    const project = this.projectsById.get(projectId);
    if (!project) return null;
    const msIndexById = new Map<string, number>();
    const milestoneStubs = project.milestones.map((m, idx) => {
      msIndexById.set(m.id, idx);
      return {
        id: `pms_${Date.now().toString(36)}_${idx}`,
        title: m.title,
        description: m.description ?? '',
      };
    });
    const projectTopIssues = this.allIssuesSorted
      .filter((i) => i.projectId === project.id && i.parentId === null)
      .slice(0, 20);
    const starterIssues = projectTopIssues.map((it, idx) => ({
      id: `psi_${Date.now().toString(36)}_${idx}`,
      title: it.title,
      description: it.description,
      status: it.status,
      priority: it.priority,
      milestoneIndex: it.milestoneId ? msIndexById.get(it.milestoneId) ?? null : null,
      labels: [...it.labels],
      estimate: it.estimate,
    }));
    return this.upsertProjectTemplate({
      name: customName?.trim() || `${project.name} template`,
      domainId: project.domainId,
      color: project.color,
      description: project.description,
      overview: project.overview ?? '',
      status: project.status,
      priority: project.priority,
      labels: [...project.labels],
      milestones: milestoneStubs,
      starterIssues,
    });
  }

  openCreateProjectWithDefaults(defaults: CreateProjectDefaults) {
    this.createProjectDefaults = { ...defaults };
    this.isCreateProjectOpen = true;
  }

  setFilterOpen(open: boolean) {
    this.isFilterOpen = open;
  }

  setDisplayOptionsOpen(open: boolean) {
    this.isDisplayOptionsOpen = open;
  }

  setSaveViewOpen(open: boolean) {
    this.isSaveViewOpen = open;
  }

  setSyncModalOpen(open: boolean) {
    this.isSyncModalOpen = open;
  }

  requestDeclineTriage(ids: string[]) {
    if (ids.length === 0) return;
    this.pendingDeclineIds = [...ids];
  }

  clearPendingDecline() {
    this.pendingDeclineIds = [];
  }

  confirmDeclineTriage(reason?: string) {
    const ids = [...this.pendingDeclineIds];
    this.pendingDeclineIds = [];
    if (ids.length === 0) return;
    const trimmed = reason?.trim();
    if (trimmed) {
      for (const id of ids) {
        this.addNoteToIssue(id, `Declined from Triage: ${trimmed}`);
      }
    }
    const declineStatus = this.getCategoryDefaultStatusId('canceled');
    this.patchIssues(
      ids,
      { status: declineStatus },
      'Declined from Triage',
      { clearSelection: true }
    );
    if (this.activeView === 'triage' && this.openIssueId && ids.includes(this.openIssueId)) {
      this.closeIssueDetail();
    }
  }

  closeTopOverlay() {
    if (this.pendingDeclineIds.length > 0) {
      this.pendingDeclineIds = [];
      return;
    }
    if (this.contextMenu !== null) {
      this.contextMenu = null;
      return;
    }
    if (this.pickerMode !== null) {
      this.closePicker();
      return;
    }
    if (this.isSyncModalOpen) {
      this.isSyncModalOpen = false;
      return;
    }
    if (this.isSaveViewOpen) {
      this.isSaveViewOpen = false;
      return;
    }
    if (this.isFilterOpen) {
      this.isFilterOpen = false;
      return;
    }
    if (this.isDisplayOptionsOpen) {
      this.isDisplayOptionsOpen = false;
      return;
    }
    if (this.isCommandPaletteOpen) {
      this.isCommandPaletteOpen = false;
      return;
    }
    if (this.isQuickCreateOpen) {
      this.isQuickCreateOpen = false;
      this.quickCreateDefaultStatus = null;
      this.quickCreateTemplateId = null;
      return;
    }
    if (this.isCreateProjectOpen) {
      this.isCreateProjectOpen = false;
      this.createProjectTemplateId = null;
      return;
    }
    if (this.templatePickerMode !== null) {
      this.templatePickerMode = null;
      return;
    }
    if (this.isTemplateManagerOpen) {
      this.isTemplateManagerOpen = false;
      return;
    }
    if (this.isStatusManagerOpen) {
      this.isStatusManagerOpen = false;
      return;
    }
    if (this.isLabelManagerOpen) {
      this.isLabelManagerOpen = false;
      return;
    }
    if (this.isSettingsOpen) {
      this.isSettingsOpen = false;
      return;
    }
    if (this.isShortcutHelpOpen) {
      this.isShortcutHelpOpen = false;
    }
  }

  // Domain Mutations: Issues
  patchIssues(
    ids: string[],
    patch: Partial<
      Pick<
        IssueData,
        | 'title'
        | 'description'
        | 'status'
        | 'priority'
        | 'projectId'
        | 'milestoneId'
        | 'dueDate'
        | 'estimate'
        | 'focused'
        | 'parentId'
      >
    >,
    actionLabel: string,
    options?: { clearSelection?: boolean }
  ) {
    if (ids.length === 0) return;
    const now = Date.now();
    const previousIssues: IssueData[] = [];
    let mutatedCount = 0;

    let nextFirstSortOrder = this.minSortOrder;
    let nextLastSortOrder = this.maxSortOrder;
    const effectiveStatusPatch =
      patch.status !== undefined && this.workflowStatesById.has(patch.status)
        ? patch.status
        : undefined;
    const nextRank =
      effectiveStatusPatch !== undefined
        ? this.getStatusRank(effectiveStatusPatch)
        : -1;

    // Pre-compute advancing IDs so 'first' ordering preserves batch order [A, B] -> A.sortOrder < B.sortOrder
    const advancingFirstSortOrder = new Map<string, number>();
    if (effectiveStatusPatch !== undefined && this.statusMoveOrdering === 'first') {
      const advancingIds: string[] = [];
      const seenAdv = new Set<string>();
      for (const id of ids) {
        if (seenAdv.has(id)) continue;
        const issue = this.issuesById.get(id);
        if (!issue) continue;
        if (effectiveStatusPatch !== issue.status && nextRank > this.getStatusRank(issue.status)) {
          advancingIds.push(id);
          seenAdv.add(id);
        }
      }
      for (let i = advancingIds.length - 1; i >= 0; i--) {
        nextFirstSortOrder -= 1000;
        advancingFirstSortOrder.set(advancingIds[i], nextFirstSortOrder);
      }
    }

    for (const id of ids) {
      const issue = this.issuesById.get(id);
      if (!issue) continue;
      previousIssues.push(issue.toJSON());

      if (effectiveStatusPatch && effectiveStatusPatch !== issue.status) {
        const prevRank = this.getStatusRank(issue.status);
        issue.notes.push({
          id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
          body: `Moved from ${this.getStatusDef(issue.status).name} to ${this.getStatusDef(effectiveStatusPatch).name}`,
          createdAt: now,
          kind: 'activity',
        });
        if (this.statusMoveOrdering === 'first' && advancingFirstSortOrder.has(issue.id)) {
          issue.sortOrder = advancingFirstSortOrder.get(issue.id)!;
        } else if (this.statusMoveOrdering === 'last' && nextRank > prevRank) {
          nextLastSortOrder += 1000;
          issue.sortOrder = nextLastSortOrder;
        }
      } else if (patch.priority && patch.priority !== issue.priority) {
        issue.notes.push({
          id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
          body: `Priority changed to ${PRIORITY_META[patch.priority].label}`,
          createdAt: now,
          kind: 'activity',
        });
      } else if (patch.dueDate !== undefined && patch.dueDate !== issue.dueDate) {
        issue.notes.push({
          id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
          body:
            patch.dueDate === null
              ? 'Removed due date'
              : `Due date set to ${formatShortDate(patch.dueDate)}`,
          createdAt: now,
          kind: 'activity',
        });
      } else if (patch.estimate !== undefined && patch.estimate !== issue.estimate) {
        issue.notes.push({
          id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
          body:
            patch.estimate === null
              ? 'Cleared estimate'
              : `Estimate set to ${patch.estimate} pts`,
          createdAt: now,
          kind: 'activity',
        });
      }

      if (patch.title !== undefined) issue.title = patch.title;
      if (patch.description !== undefined) issue.description = patch.description;
      if (effectiveStatusPatch !== undefined) issue.status = effectiveStatusPatch;
      if (patch.priority !== undefined) issue.priority = patch.priority;
      if (patch.projectId !== undefined) {
        if (patch.projectId !== issue.projectId && patch.milestoneId === undefined) {
          issue.milestoneId = null;
        }
        issue.projectId = patch.projectId;
      }
      if (patch.milestoneId !== undefined) issue.milestoneId = patch.milestoneId;
      if (patch.dueDate !== undefined) issue.dueDate = patch.dueDate;
      if (patch.estimate !== undefined) issue.estimate = patch.estimate;
      if (patch.focused !== undefined) issue.focused = patch.focused;
      if (patch.parentId !== undefined) issue.parentId = patch.parentId;
      issue.updatedAt = now;

      this.dirtyQueue.set(issue.id, issue.toJSON());
      mutatedCount++;
    }

    if (mutatedCount === 0) return;

    this.undoStack = [
      ...this.undoStack.slice(-24),
      { label: actionLabel, previousIssues },
    ];

    if (options?.clearSelection) {
      this.selectedIds.clear();
    }

    this.reconcileSelectionAndCursor();
    this.scheduleFlush();

    const targetSuffix = mutatedCount === 1 ? ids[0] : `${mutatedCount} issues`;
    this.showToast(`${actionLabel} · ${targetSuffix}`, true);
  }

  deleteIssues(ids: string[]) {
    if (ids.length === 0) return;
    this.cancelInlineRename();

    const previousIssues: IssueData[] = [];
    const deletedIds: string[] = [];

    for (const id of ids) {
      const issue = this.issuesById.get(id);
      if (!issue) continue;
      previousIssues.push(issue.toJSON());
      deletedIds.push(id);
    }

    if (deletedIds.length === 0) return;

    const deletedSet = new Set(deletedIds);
    for (const issue of this.issuesById.values()) {
      if (deletedSet.has(issue.id)) continue;
      const touchesParent = Boolean(issue.parentId && deletedSet.has(issue.parentId));
      const touchesBlocking = issue.blockingIds.some((bid) => deletedSet.has(bid));
      const touchesBlockedBy = issue.blockedByIds.some((bid) => deletedSet.has(bid));
      const touchesDup = Boolean(
        issue.duplicateOfId && deletedSet.has(issue.duplicateOfId)
      );

      if (touchesParent || touchesBlocking || touchesBlockedBy || touchesDup) {
        previousIssues.push(issue.toJSON());
        if (touchesParent) issue.parentId = null;
        if (touchesBlocking) {
          issue.blockingIds = issue.blockingIds.filter((bid) => !deletedSet.has(bid));
        }
        if (touchesBlockedBy) {
          issue.blockedByIds = issue.blockedByIds.filter((bid) => !deletedSet.has(bid));
        }
        if (touchesDup) issue.duplicateOfId = null;
        this.dirtyQueue.set(issue.id, issue.toJSON());
      }
    }

    for (const id of deletedIds) {
      this.issuesById.delete(id);
      this.dirtyQueue.delete(id);
      this.selectedIds.delete(id);
      if (this.openIssueId === id) this.openIssueId = null;
    }

    const label =
      deletedIds.length === 1
        ? `Deleted ${deletedIds[0]}`
        : `Deleted ${deletedIds.length} issues`;

    this.undoStack = [
      ...this.undoStack.slice(-24),
      { label, previousIssues },
    ];

    this.reconcileSelectionAndCursor();
    this.scheduleFlush();
    deleteIssuesBatch(deletedIds).catch((err) => {
      this.handlePersistError('deleted issues', err);
    });
    this.syncChannel.post({
      type: 'DELETE_ISSUES',
      ids: deletedIds,
      senderId: TAB_SENDER_ID,
    });
    this.scheduleFolderAutoSync();

    this.showToast(label, true);
  }

  addRelation(
    sourceId: string,
    targetId: string,
    kind: 'blocking' | 'blockedBy'
  ) {
    if (sourceId === targetId) return;
    const source = this.issuesById.get(sourceId);
    const target = this.issuesById.get(targetId);
    if (!source || !target) return;

    const alreadyLinked =
      kind === 'blocking'
        ? source.blockingIds.includes(targetId)
        : source.blockedByIds.includes(targetId);
    if (alreadyLinked) return;

    const now = Date.now();
    const previousIssues = [source.toJSON(), target.toJSON()];

    if (kind === 'blocking') {
      source.blockingIds = [...source.blockingIds, targetId];
      if (!target.blockedByIds.includes(sourceId)) {
        target.blockedByIds = [...target.blockedByIds, sourceId];
      }
      source.notes.push({
        id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
        body: `Marked as blocking ${target.id}`,
        createdAt: now,
        kind: 'activity',
      });
    } else {
      source.blockedByIds = [...source.blockedByIds, targetId];
      if (!target.blockingIds.includes(sourceId)) {
        target.blockingIds = [...target.blockingIds, sourceId];
      }
      source.notes.push({
        id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
        body: `Marked as blocked by ${target.id}`,
        createdAt: now,
        kind: 'activity',
      });
    }

    source.updatedAt = now;
    target.updatedAt = now;
    this.dirtyQueue.set(source.id, source.toJSON());
    this.dirtyQueue.set(target.id, target.toJSON());

    const label =
      kind === 'blocking'
        ? `${source.id} blocks ${target.id}`
        : `${source.id} blocked by ${target.id}`;
    this.undoStack = [
      ...this.undoStack.slice(-24),
      { label, previousIssues },
    ];

    this.scheduleFlush();
    this.showToast(label, true);
  }

  removeRelation(
    sourceId: string,
    targetId: string,
    kind: 'blocking' | 'blockedBy'
  ) {
    const source = this.issuesById.get(sourceId);
    const target = this.issuesById.get(targetId);
    if (!source) return;

    const now = Date.now();
    const previousIssues = [source.toJSON()];
    if (target) previousIssues.push(target.toJSON());

    if (kind === 'blocking') {
      source.blockingIds = source.blockingIds.filter((id) => id !== targetId);
      if (target) {
        target.blockedByIds = target.blockedByIds.filter((id) => id !== sourceId);
      }
    } else {
      source.blockedByIds = source.blockedByIds.filter((id) => id !== targetId);
      if (target) {
        target.blockingIds = target.blockingIds.filter((id) => id !== sourceId);
      }
    }

    source.updatedAt = now;
    this.dirtyQueue.set(source.id, source.toJSON());
    if (target) {
      target.updatedAt = now;
      this.dirtyQueue.set(target.id, target.toJSON());
    }

    this.undoStack = [
      ...this.undoStack.slice(-24),
      { label: `Removed link with ${targetId}`, previousIssues },
    ];

    this.scheduleFlush();
    this.showToast(`Removed link with ${targetId}`, true);
  }

  markAsDuplicate(duplicateId: string, canonicalId: string) {
    if (duplicateId === canonicalId) return;
    const dup = this.issuesById.get(duplicateId);
    const canonical = this.issuesById.get(canonicalId);
    if (!dup || !canonical) return;

    const now = Date.now();
    const previousIssues = [dup.toJSON(), canonical.toJSON()];

    dup.status = this.getCategoryDefaultStatusId('canceled');
    dup.duplicateOfId = canonical.id;
    dup.notes.push({
      id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
      body: `Marked as duplicate of ${canonical.id}`,
      createdAt: now,
      kind: 'activity',
    });
    dup.updatedAt = now;

    const userNotes = dup.notes.filter((n) => n.kind === 'note');
    for (const note of userNotes) {
      canonical.notes.push({
        id: `mrg_${now}_${Math.random().toString(36).slice(2, 6)}`,
        body: `Merged from ${dup.id}: ${note.body}`,
        createdAt: now,
        kind: 'note',
      });
    }
    canonical.notes.push({
      id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
      body: `Merged duplicate ${dup.id} (${dup.title})`,
      createdAt: now,
      kind: 'activity',
    });
    canonical.updatedAt = now;

    this.dirtyQueue.set(dup.id, dup.toJSON());
    this.dirtyQueue.set(canonical.id, canonical.toJSON());

    this.undoStack = [
      ...this.undoStack.slice(-24),
      { label: `Merged ${dup.id} into ${canonical.id}`, previousIssues },
    ];

    this.reconcileSelectionAndCursor();
    this.scheduleFlush();
    this.showToast(`Marked ${dup.id} duplicate of ${canonical.id}`, true);
  }

  clearDuplicate(issueId: string) {
    const issue = this.issuesById.get(issueId);
    if (!issue || !issue.duplicateOfId) return;
    const now = Date.now();
    const previousIssues = [issue.toJSON()];
    issue.duplicateOfId = null;
    issue.updatedAt = now;
    this.dirtyQueue.set(issue.id, issue.toJSON());
    this.undoStack = [
      ...this.undoStack.slice(-24),
      { label: `Cleared duplicate link on ${issue.id}`, previousIssues },
    ];
    this.scheduleFlush();
    this.showToast(`Cleared duplicate link · ${issue.id}`, true);
  }

  toggleLabelOnIssues(ids: string[], labelId: string) {
    if (ids.length === 0) return;
    const now = Date.now();
    const previousIssues: IssueData[] = [];
    const targetLabel = this.labelsById.get(labelId);
    const labelName = targetLabel?.name ?? 'Label';
    const group = targetLabel?.groupId
      ? this.labelGroupsById.get(targetLabel.groupId) ?? null
      : null;
    const exclusiveSiblingIds =
      group && group.exclusive
        ? new Set(
            this.labels
              .filter((l) => l.groupId === group.id && l.id !== labelId)
              .map((l) => l.id)
          )
        : null;

    const allHave = ids.every((id) => this.issuesById.get(id)?.labels.includes(labelId));

    for (const id of ids) {
      const issue = this.issuesById.get(id);
      if (!issue) continue;
      previousIssues.push(issue.toJSON());
      if (allHave) {
        issue.labels = issue.labels.filter((l) => l !== labelId);
      } else {
        let base = issue.labels;
        if (exclusiveSiblingIds && exclusiveSiblingIds.size > 0) {
          base = base.filter((l) => !exclusiveSiblingIds.has(l));
        }
        issue.labels = base.includes(labelId) ? base : [...base, labelId];
      }
      issue.updatedAt = now;
      this.dirtyQueue.set(issue.id, issue.toJSON());
    }

    if (previousIssues.length === 0) return;
    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `${allHave ? 'Removed' : 'Added'} ${labelName}`,
        previousIssues,
      },
    ];
    this.reconcileSelectionAndCursor();
    this.scheduleFlush();
    this.showToast(
      `${allHave ? 'Removed' : 'Added'} ${labelName} · ${
        previousIssues.length === 1 ? ids[0] : `${previousIssues.length} issues`
      }`,
      true
    );
  }

  toggleFocusOnIssues(ids: string[]) {
    if (ids.length === 0) return;
    const allFocused = ids.every((id) => this.issuesById.get(id)?.focused);
    this.patchIssues(
      ids,
      { focused: !allFocused },
      !allFocused ? 'Added to Focus' : 'Removed from Focus'
    );
  }

  addNoteToIssue(issueId: string, body: string) {
    const trimmed = body.trim();
    if (!trimmed) return;
    const issue = this.issuesById.get(issueId);
    if (!issue) return;

    const now = Date.now();
    const previousIssues = [issue.toJSON()];
    issue.notes = [
      ...issue.notes,
      {
        id: `note_${now}_${Math.random().toString(36).slice(2, 6)}`,
        body: trimmed,
        createdAt: now,
        kind: 'note',
      },
    ];
    issue.updatedAt = now;
    this.dirtyQueue.set(issue.id, issue.toJSON());
    this.undoStack = [
      ...this.undoStack.slice(-24),
      { label: `Added note to ${issue.id}`, previousIssues },
    ];
    this.scheduleFlush();
  }

  toggleChecklistInDescription(issueId: string, lineIdx: number) {
    const issue = this.issuesById.get(issueId);
    if (!issue) return;
    const lines = issue.description.split('\n');
    const line = lines[lineIdx];
    if (line === undefined) return;
    const match = line.match(/^(\s*[-*]\s+\[)([ xX])(\]\s*.*)$/);
    if (!match) return;
    const nextMark = match[2] === ' ' ? 'x' : ' ';
    lines[lineIdx] = `${match[1]}${nextMark}${match[3]}`;
    this.patchIssues(
      [issue.id],
      { description: lines.join('\n') },
      nextMark === 'x' ? 'Checked checklist item' : 'Unchecked checklist item'
    );
  }

  toggleChecklistInNote(issueId: string, noteId: string, lineIdx: number) {
    const issue = this.issuesById.get(issueId);
    if (!issue) return;
    const note = issue.notes.find((n) => n.id === noteId && n.kind === 'note');
    if (!note) return;
    const lines = note.body.split('\n');
    const line = lines[lineIdx];
    if (line === undefined) return;
    const match = line.match(/^(\s*[-*]\s+\[)([ xX])(\]\s*.*)$/);
    if (!match) return;
    const nextMark = match[2] === ' ' ? 'x' : ' ';
    lines[lineIdx] = `${match[1]}${nextMark}${match[3]}`;

    const now = Date.now();
    const previousIssues = [issue.toJSON()];
    issue.notes = issue.notes.map((n) =>
      n.id === noteId ? { ...n, body: lines.join('\n') } : n
    );
    issue.updatedAt = now;
    this.dirtyQueue.set(issue.id, issue.toJSON());
    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: nextMark === 'x' ? 'Checked note item' : 'Unchecked note item',
        previousIssues,
      },
    ];
    this.scheduleFlush();
  }

  createIssue(input: {
    title: string;
    description: string;
    status: IssueStatus;
    priority: IssuePriority;
    projectId: string | null;
    domainId?: string | null;
    milestoneId?: string | null;
    labels?: string[];
    parentId?: string | null;
    dueDate?: number | null;
    estimate?: number | null;
    focused?: boolean;
  }): IssueModel {
    const project = input.projectId ? this.projectsById.get(input.projectId) : null;
    const resolvedDomainId =
      (input.domainId && this.domainsById.has(input.domainId)
        ? input.domainId
        : null) ??
      project?.domainId ??
      this.effectiveDomainId ??
      this.defaultDomainId;
    const targetDomain = this.getDomain(resolvedDomainId);
    const nextNum = this.maxNumber + 1;
    const domainSeq =
      resolvedDomainId === this.defaultDomainId && targetDomain.key === 'ENG'
        ? Math.max(targetDomain.nextIssueNumber, nextNum)
        : targetDomain.nextIssueNumber;
    const identifier = `${targetDomain.key}-${domainSeq}`;
    const id = this.issuesById.has(identifier) ? `iss_${nextNum}_${Date.now().toString(36)}` : identifier;

    const domainStates = this.workflowStatesForDomain(resolvedDomainId);
    const requestedState = this.workflowStatesById.get(input.status);
    let resolvedStatus = input.status;
    if (
      !requestedState ||
      (this.domains.length > 1 &&
        (requestedState.domainId ?? this.defaultDomainId) !== resolvedDomainId)
    ) {
      const cat = requestedState?.category ?? inferFallbackCategory(input.status);
      resolvedStatus =
        pickStateForCategory(domainStates, cat)?.id ??
        this.defaultIssueStatusIdForDomain(resolvedDomainId);
    }

    const sanitizedLabels = input.labels
      ? sanitizeLabelIdsForDomain(input.labels, this.labelsById, resolvedDomainId)
      : [];

    const now = Date.now();
    const data: IssueData = {
      id,
      identifier,
      domainId: resolvedDomainId,
      number: nextNum,
      title: input.title.trim(),
      description: input.description.trim(),
      status: resolvedStatus,
      priority: input.priority,
      projectId: input.projectId,
      milestoneId: input.milestoneId ?? null,
      labels: sanitizedLabels,
      parentId: input.parentId ?? null,
      dueDate: input.dueDate ?? null,
      estimate: input.estimate ?? null,
      blockingIds: [],
      blockedByIds: [],
      duplicateOfId: null,
      sortOrder: this.minSortOrder - 1000,
      focused: Boolean(input.focused),
      notes: [],
      createdAt: now,
      updatedAt: now,
    };

    const previousDomains = toJS(this.domains);
    this.domains = this.domains.map((d) =>
      d.id === resolvedDomainId
        ? { ...d, nextIssueNumber: domainSeq + 1, updatedAt: now }
        : d
    );
    this.saveAndSyncDomains();

    const model = new IssueModel(data, this);
    this.issuesById.set(model.id, model);
    this.maxNumber = nextNum;
    if (input.parentId) {
      this.expandedParentIds.add(input.parentId);
    }
    this.dirtyQueue.set(model.id, data);
    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `Created ${model.identifier}`,
        previousIssues: [],
        createdIds: [model.id],
        previousDomains,
      },
    ];
    if (!this.openIssueId) {
      this.activeIssueId = model.id;
    }
    this.reconcileSelectionAndCursor();
    this.scheduleFlush();
    this.showToast(`Created ${model.identifier}`, true);
    return model;
  }

  // Domain Mutations: Domains (C2)
  createDomain(input: {
    name: string;
    key: string;
    color?: string;
    icon?: string | null;
    description?: string;
  }): DomainDef | null {
    const trimmed = input.name.trim();
    const key = normalizeDomainKey(input.key || trimmed);
    if (!trimmed) return null;
    if (!isValidDomainKey(key)) {
      this.showToast('Domain key must be 2–5 letters or numbers', false);
      return null;
    }
    if (this.domains.some((d) => d.key === key)) {
      this.showToast(`Domain key "${key}" is already in use`, false);
      return null;
    }
    const now = Date.now();
    const id = toSlugId('dom', key);
    const maxPos = this.domains.reduce((m, d) => Math.max(m, d.position), -1);
    const created: DomainDef = {
      id,
      name: trimmed,
      key,
      color: input.color ?? '#5E6AD2',
      icon: input.icon?.trim() ? input.icon.trim() : 'layers',
      position: maxPos + 1,
      description: input.description?.trim() || undefined,
      nextIssueNumber: 1,
      updatedAt: now,
    };

    const previousDomains = toJS(this.domains);
    const previousWorkflowStates = toJS(this.workflowStates);
    const seededStates = createWorkflowStatesForDomain(id, DEFAULT_WORKFLOW_STATES);

    this.domains = [...this.domains, created];
    this.workflowStates = [...this.workflowStates, ...seededStates];
    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `Created domain ${trimmed}`,
        previousIssues: [],
        previousDomains,
        previousWorkflowStates,
      },
    ];
    this.saveAndSyncDomains();
    this.saveAndSyncWorkflowStates();
    this.showToast(`Created domain ${trimmed} (${key})`, true);
    return created;
  }

  updateDomain(
    domainId: string,
    patch: Partial<Pick<DomainDef, 'name' | 'key' | 'color' | 'icon' | 'description'>>
  ): boolean {
    const idx = this.domains.findIndex((d) => d.id === domainId);
    if (idx === -1) return false;
    const current = this.domains[idx];
    const nextName =
      patch.name !== undefined ? patch.name.trim() || current.name : current.name;
    let nextKey = current.key;
    if (patch.key !== undefined) {
      const normalized = normalizeDomainKey(patch.key);
      if (!isValidDomainKey(normalized)) {
        this.showToast('Domain key must be 2–5 letters or numbers', false);
        return false;
      }
      if (this.domains.some((d) => d.id !== domainId && d.key === normalized)) {
        this.showToast(`Domain key "${normalized}" is already in use`, false);
        return false;
      }
      nextKey = normalized;
    }

    const now = Date.now();
    const previousDomains = toJS(this.domains);
    const previousIssues: IssueData[] = [];
    const keyChanged = nextKey !== current.key;

    this.domains = this.domains.map((d) =>
      d.id === domainId
        ? {
            ...d,
            name: nextName,
            key: nextKey,
            color: patch.color ?? d.color,
            icon: patch.icon === undefined ? d.icon : patch.icon,
            description:
              patch.description === undefined
                ? d.description
                : patch.description.trim() || undefined,
            updatedAt: now,
          }
        : d
    );

    if (keyChanged) {
      for (const issue of this.issuesById.values()) {
        if (issue.domainId === domainId) {
          const updatedIdent = renameIdentifierPrefix(
            issue.identifier,
            current.key,
            nextKey
          );
          if (updatedIdent !== issue.identifier) {
            previousIssues.push(issue.toJSON());
            const prevAliases = new Set(issue.previousIdentifiers);
            prevAliases.add(issue.identifier);
            issue.previousIdentifiers = Array.from(prevAliases);
            issue.identifier = updatedIdent;
            issue.updatedAt = now;
            this.dirtyQueue.set(issue.id, issue.toJSON());
          }
        }
      }
      if (previousIssues.length > 0) this.scheduleFlush();
    }

    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: keyChanged
          ? `Renamed domain key ${current.key} → ${nextKey}`
          : `Updated domain ${nextName}`,
        previousIssues,
        previousDomains,
      },
    ];
    this.saveAndSyncDomains();
    this.showToast(`Updated domain ${nextName}`, true);
    return true;
  }

  moveDomain(domainId: string, direction: 'up' | 'down'): boolean {
    const sorted = this.orderedDomains;
    const idx = sorted.findIndex((d) => d.id === domainId);
    if (idx === -1) return false;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sorted.length) return false;
    const reordered = [...sorted];
    const [item] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, item);
    const now = Date.now();
    this.domains = reordered.map((d, i) => ({ ...d, position: i, updatedAt: now }));
    this.saveAndSyncDomains();
    return true;
  }

  setDefaultDomain(domainId: string): boolean {
    const target = this.domainsById.get(domainId);
    if (!target || target.isDefault) return false;
    const now = Date.now();
    this.domains = this.domains.map((d) => ({
      ...d,
      isDefault: d.id === domainId ? true : undefined,
      updatedAt: now,
    }));
    this.saveAndSyncDomains();
    this.showToast(`Set ${target.name} as default domain`, false);
    return true;
  }

  deleteDomain(
    domainId: string,
    options?: {
      targetDomainId?: string;
      labelPolicy?: 'move' | 'promote';
    }
  ): boolean {
    if (this.domains.length <= 1) {
      this.showToast('At least one domain is required', false);
      return false;
    }
    const target = this.domainsById.get(domainId);
    if (!target) return false;

    const counts = this.domainCounts(domainId);
    const fallbackDomain =
      (options?.targetDomainId &&
      options.targetDomainId !== domainId &&
      this.domainsById.has(options.targetDomainId)
        ? this.domainsById.get(options.targetDomainId)
        : null) ??
      this.orderedDomains.find((d) => d.id !== domainId);
    if (!fallbackDomain) return false;

    if ((counts.issues > 0 || counts.projects > 0) && !options?.targetDomainId) {
      this.showToast('Select a target domain to reassign existing items', false);
      return false;
    }

    const labelPolicy = options?.labelPolicy ?? 'promote';
    const now = Date.now();
    const previousDomains = toJS(this.domains);
    const previousProjects = toJS(this.projects);
    const previousWorkflowStates = toJS(this.workflowStates);
    const previousLabels = toJS(this.labels);
    const previousLabelGroups = toJS(this.labelGroups);
    const previousCustomViews = toJS(this.customViews);
    const previousIssues: IssueData[] = [];

    const targetStates = this.workflowStates.filter(
      (s) => (s.domainId ?? this.defaultDomainId) === fallbackDomain.id
    );
    const nextFallbackDefault = target.isDefault ? fallbackDomain.id : null;

    let nextSeq = fallbackDomain.nextIssueNumber;

    // Reassign issues + map statuses by canonical category + preserve identifier alias
    for (const issue of this.issuesById.values()) {
      if (issue.domainId === domainId) {
        previousIssues.push(issue.toJSON());
        const cat = issue.statusCategory;
        const mappedState = pickStateForCategory(
          targetStates.length > 0 ? targetStates : DEFAULT_WORKFLOW_STATES,
          cat
        );
        const aliases = new Set(issue.previousIdentifiers);
        aliases.add(issue.identifier);
        issue.previousIdentifiers = Array.from(aliases);
        issue.domainId = fallbackDomain.id;
        issue.identifier = `${fallbackDomain.key}-${nextSeq++}`;
        if (mappedState) issue.status = mappedState.id;
        issue.updatedAt = now;
        this.dirtyQueue.set(issue.id, issue.toJSON());
      }
    }

    // Reassign projects
    this.projects = this.projects.map((p) =>
      (p.domainId ?? this.defaultDomainId) === domainId
        ? { ...p, domainId: fallbackDomain.id, updatedAt: now }
        : p
    );

    // Move or promote domain-scoped label groups & labels
    this.labelGroups = this.labelGroups.map((g) =>
      g.domainId === domainId
        ? { ...g, domainId: labelPolicy === 'move' ? fallbackDomain.id : null }
        : g
    );
    this.labels = this.labels.map((l) =>
      l.domainId === domainId
        ? { ...l, domainId: labelPolicy === 'move' ? fallbackDomain.id : null }
        : l
    );

    // Remove deleted domain's workflow states & keep remaining valid
    this.workflowStates = this.workflowStates.filter(
      (s) => (s.domainId ?? this.defaultDomainId) !== domainId
    );
    if (this.workflowStates.length === 0) {
      this.workflowStates = createWorkflowStatesForDomain(
        fallbackDomain.id,
        DEFAULT_WORKFLOW_STATES,
        true
      );
    }

    // Graceful fallback for custom views pinned to deleted domain
    this.customViews = this.customViews.map((cv) =>
      cv.domainId === domainId ? { ...cv, domainId: null } : cv
    );
    this.savedProjectViews = this.savedProjectViews.map((sv) =>
      sv.domainId === domainId ? { ...sv, domainId: null } : sv
    );

    // Remove domain and shift default + nextIssueNumber
    this.domains = this.domains
      .filter((d) => d.id !== domainId)
      .map((d) =>
        d.id === fallbackDomain.id
          ? {
              ...d,
              nextIssueNumber: nextSeq,
              ...(nextFallbackDefault ? { isDefault: true } : {}),
              updatedAt: now,
            }
          : d
      );

    if (this.activeDomainId === domainId) {
      this.activeDomainId = null;
    }

    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `Deleted domain ${target.name}`,
        previousIssues,
        previousDomains,
        previousProjects,
        previousWorkflowStates,
        previousLabels,
        previousLabelGroups,
        previousCustomViews,
      },
    ];

    this.saveAndSyncDomains();
    this.saveAndSyncProjects();
    this.saveAndSyncWorkflowStates();
    this.saveAndSyncLabels();
    this.saveAndSyncLabelGroups();
    this.saveAndSyncCustomViews();
    if (previousIssues.length > 0) this.scheduleFlush();
    this.reconcileSelectionAndCursor();
    this.showToast(
      counts.issues > 0 || counts.projects > 0
        ? `Deleted ${target.name} · moved items to ${fallbackDomain.name}`
        : `Deleted domain ${target.name}`,
      true
    );
    return true;
  }

  moveIssuesToDomain(issueIds: string[], targetDomainId: string): number {
    const targetDomain = this.domainsById.get(targetDomainId);
    if (!targetDomain) return 0;

    const toMove = issueIds
      .map((id) => this.issuesById.get(id))
      .filter((i): i is IssueModel => i !== undefined && i.domainId !== targetDomainId);
    if (toMove.length === 0) return 0;

    const now = Date.now();
    const previousIssues: IssueData[] = [];
    const previousDomains = toJS(this.domains);
    const targetStates = this.workflowStatesForDomain(targetDomainId);
    let nextSeq = targetDomain.nextIssueNumber;

    for (const issue of toMove) {
      previousIssues.push(issue.toJSON());
      const cat = issue.statusCategory;
      const mapped = pickStateForCategory(targetStates, cat);
      const aliases = new Set(issue.previousIdentifiers);
      aliases.add(issue.identifier);
      issue.previousIdentifiers = Array.from(aliases);
      issue.domainId = targetDomainId;
      issue.identifier = `${targetDomain.key}-${nextSeq++}`;
      if (mapped) issue.status = mapped.id;
      issue.labels = sanitizeLabelIdsForDomain(
        issue.labels,
        this.labelsById,
        targetDomainId
      );
      issue.updatedAt = now;
      this.dirtyQueue.set(issue.id, issue.toJSON());
    }

    this.domains = this.domains.map((d) =>
      d.id === targetDomainId
        ? { ...d, nextIssueNumber: nextSeq, updatedAt: now }
        : d
    );
    this.saveAndSyncDomains();
    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label:
          toMove.length === 1
            ? `Moved ${toMove[0].identifier} to ${targetDomain.name}`
            : `Moved ${toMove.length} issues to ${targetDomain.name}`,
        previousIssues,
        previousDomains,
      },
    ];
    this.scheduleFlush();
    this.reconcileSelectionAndCursor();
    this.showToast(
      `Moved ${toMove.length} issue${toMove.length === 1 ? '' : 's'} to ${targetDomain.name}`,
      true
    );
    return toMove.length;
  }

  requestMoveProjectToDomain(projectId: string, targetDomainId: string) {
    const project = this.projectsById.get(projectId);
    const targetDomain = this.domainsById.get(targetDomainId);
    if (!project || !targetDomain) return;
    if ((project.domainId ?? this.defaultDomainId) === targetDomainId) return;
    const issueCount = Array.from(this.issuesById.values()).filter(
      (i) => i.projectId === projectId && i.domainId !== targetDomainId
    ).length;
    if (issueCount > 0) {
      this.pendingMoveProjectDomain = { projectId, targetDomainId };
    } else {
      this.moveProjectToDomain(projectId, targetDomainId, false);
    }
  }

  clearPendingMoveProjectDomain() {
    this.pendingMoveProjectDomain = null;
  }

  moveProjectToDomain(
    projectId: string,
    targetDomainId: string,
    includeIssues = false
  ): boolean {
    const project = this.projectsById.get(projectId);
    const targetDomain = this.domainsById.get(targetDomainId);
    if (!project || !targetDomain) return false;
    this.pendingMoveProjectDomain = null;

    const now = Date.now();
    const previousProjects = toJS(this.projects);
    const previousDomains = toJS(this.domains);
    const previousIssues: IssueData[] = [];

    this.projects = this.projects.map((p) =>
      p.id === projectId
        ? {
            ...p,
            domainId: targetDomainId,
            labels: sanitizeLabelIdsForDomain(p.labels, this.labelsById, targetDomainId),
            updatedAt: now,
          }
        : p
    );

    let movedIssuesCount = 0;
    if (includeIssues) {
      const targetStates = this.workflowStatesForDomain(targetDomainId);
      let nextSeq = targetDomain.nextIssueNumber;
      for (const issue of this.issuesById.values()) {
        if (issue.projectId === projectId && issue.domainId !== targetDomainId) {
          previousIssues.push(issue.toJSON());
          const mapped = pickStateForCategory(targetStates, issue.statusCategory);
          const aliases = new Set(issue.previousIdentifiers);
          aliases.add(issue.identifier);
          issue.previousIdentifiers = Array.from(aliases);
          issue.domainId = targetDomainId;
          issue.identifier = `${targetDomain.key}-${nextSeq++}`;
          if (mapped) issue.status = mapped.id;
          issue.labels = sanitizeLabelIdsForDomain(
            issue.labels,
            this.labelsById,
            targetDomainId
          );
          issue.updatedAt = now;
          this.dirtyQueue.set(issue.id, issue.toJSON());
          movedIssuesCount++;
        }
      }
      if (movedIssuesCount > 0) {
        this.domains = this.domains.map((d) =>
          d.id === targetDomainId
            ? { ...d, nextIssueNumber: nextSeq, updatedAt: now }
            : d
        );
        this.saveAndSyncDomains();
        this.scheduleFlush();
      }
    }

    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `Moved project ${project.name} to ${targetDomain.name}`,
        previousIssues,
        previousProjects,
        previousDomains,
      },
    ];
    this.saveAndSyncProjects();
    this.showToast(
      movedIssuesCount > 0
        ? `Moved ${project.name} and ${movedIssuesCount} issues to ${targetDomain.name}`
        : `Moved ${project.name} to ${targetDomain.name}`,
      true
    );
    return true;
  }

  // Domain Mutations: Projects & Milestones
  createProject(
    input:
      | string
      | {
          name: string;
          domainId?: string | null;
          color?: string;
          icon?: string | null;
          description?: string;
          overview?: string;
          status?: ProjectStatus;
          priority?: IssuePriority;
          health?: ProjectHealth | null;
          targetDate?: number | null;
          labels?: string[];
          milestones?: ProjectMilestone[];
        },
    colorArg = '#5E6AD2'
  ): Project | null {
    const opts =
      typeof input === 'string' ? { name: input, color: colorArg } : input;
    const trimmed = opts.name.trim();
    if (!trimmed) return null;
    const resolvedDomainId =
      (opts.domainId && this.domainsById.has(opts.domainId)
        ? opts.domainId
        : null) ??
      this.activeDomainId ??
      this.defaultDomainId;
    const now = Date.now();
    const project: Project = {
      id: `proj_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      domainId: resolvedDomainId,
      color: opts.color ?? '#5E6AD2',
      icon: opts.icon?.trim() ? opts.icon.trim() : pickRandomDefaultProjectIcon(),
      description: opts.description?.trim() ?? '',
      overview: opts.overview ?? '',
      status: opts.status ?? 'planned',
      priority: opts.priority ?? 'none',
      health: opts.health ?? null,
      targetDate: opts.targetDate ?? null,
      labels: opts.labels
        ? sanitizeLabelIdsForDomain(opts.labels, this.labelsById, resolvedDomainId)
        : [],
      milestones: opts.milestones ? opts.milestones.map((m) => ({ ...m })) : [],
      archived: false,
      updatedAt: now,
    };
    this.projects = [...this.projects, project];
    this.activeProjectCursorId = project.id;
    this.saveAndSyncProjects();
    this.showToast(`Created project ${trimmed}`, false);
    return project;
  }

  updateProject(
    projectId: string,
    patch: Partial<
      Pick<
        Project,
        | 'name'
        | 'color'
        | 'icon'
        | 'description'
        | 'overview'
        | 'status'
        | 'priority'
        | 'startDate'
        | 'targetDate'
        | 'health'
        | 'labels'
        | 'archived'
      >
    >
  ) {
    const idx = this.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return;
    const current = this.projects[idx];
    const next: Project = {
      ...current,
      ...patch,
      icon:
        patch.icon !== undefined
          ? patch.icon?.trim()
            ? patch.icon.trim()
            : current.icon?.trim()
              ? current.icon
              : getFallbackProjectIcon(current.id)
          : current.icon,
      name:
        patch.name !== undefined
          ? patch.name.trim() || current.name
          : current.name,
      labels: patch.labels !== undefined ? [...patch.labels] : current.labels,
      updatedAt: Date.now(),
    };
    const updated = [...this.projects];
    updated[idx] = next;
    this.projects = updated;
    this.saveAndSyncProjects();

    if (patch.status) {
      this.showToast(
        `Project status · ${this.getProjectStatusDef(patch.status).name}`,
        false
      );
    } else if (patch.priority) {
      this.showToast(
        `Project priority · ${PRIORITY_META[patch.priority].label}`,
        false
      );
    } else if (patch.health) {
      this.showToast(
        `Project health · ${PROJECT_HEALTH_META[patch.health].label}`,
        false
      );
    } else if (patch.archived !== undefined) {
      this.showToast(
        patch.archived ? `Archived ${next.name}` : `Restored ${next.name}`,
        false
      );
    }
  }

  toggleChecklistInProjectOverview(projectId: string, lineIndex: number) {
    const proj = this.projectsById.get(projectId);
    if (!proj || !proj.overview) return;
    const lines = proj.overview.split(/\r?\n/);
    const line = lines[lineIndex];
    if (line === undefined) return;
    const match = line.match(/^(\s*[-*]\s+)\[([ xX])\](\s+.*)$/);
    if (!match) return;
    const nextMark = match[2].toLowerCase() === 'x' ? ' ' : 'x';
    lines[lineIndex] = `${match[1]}[${nextMark}]${match[3]}`;
    this.updateProject(projectId, { overview: lines.join('\n') });
  }

  addProjectUpdate(projectId: string, health: ProjectHealth, body: string): ProjectUpdate | null {
    const trimmed = body.trim();
    if (!trimmed) return null;
    const idx = this.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return null;

    const proj = this.projects[idx];
    const update: ProjectUpdate = {
      id: `upd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      health,
      body: trimmed,
      createdAt: Date.now(),
    };
    const nextUpdates = [update, ...(proj.updates ?? [])];
    const updated = [...this.projects];
    updated[idx] = {
      ...proj,
      health,
      updates: nextUpdates,
      updatedAt: Date.now(),
    };
    this.projects = updated;
    this.saveAndSyncProjects();
    this.showToast(`Posted update · ${PROJECT_HEALTH_META[health].label}`, false);
    return update;
  }

  toggleChecklistInProjectUpdate(
    projectId: string,
    updateId: string,
    lineIndex: number
  ) {
    const idx = this.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return;
    const proj = this.projects[idx];
    const updates = proj.updates ?? [];
    const uIdx = updates.findIndex((u) => u.id === updateId);
    if (uIdx === -1) return;
    const lines = updates[uIdx].body.split(/\r?\n/);
    const line = lines[lineIndex];
    if (line === undefined) return;
    const match = line.match(/^(\s*[-*]\s+)\[([ xX])\](\s+.*)$/);
    if (!match) return;
    const nextMark = match[2].toLowerCase() === 'x' ? ' ' : 'x';
    lines[lineIndex] = `${match[1]}[${nextMark}]${match[3]}`;
    const nextUpdates = [...updates];
    nextUpdates[uIdx] = { ...updates[uIdx], body: lines.join('\n') };
    const updated = [...this.projects];
    updated[idx] = { ...proj, updates: nextUpdates, updatedAt: Date.now() };
    this.projects = updated;
    this.saveAndSyncProjects();
  }

  deleteProjectUpdate(projectId: string, updateId: string) {
    const idx = this.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return;
    const proj = this.projects[idx];
    const currentUpdates = proj.updates ?? [];
    if (!currentUpdates.some((u) => u.id === updateId)) return;

    const previousProjects = toJS(this.projects);
    const nextUpdates = currentUpdates.filter((u) => u.id !== updateId);
    const updated = [...this.projects];
    updated[idx] = {
      ...proj,
      updates: nextUpdates,
      health: nextUpdates[0]?.health ?? null,
      updatedAt: Date.now(),
    };
    this.projects = updated;
    this.undoStack = [
      ...this.undoStack.slice(-24),
      { label: 'Deleted project update', previousIssues: [], previousProjects },
    ];
    this.saveAndSyncProjects();
    this.showToast('Deleted project update', true);
  }

  addProjectResource(
    projectId: string,
    title: string,
    url: string
  ): ProjectResource | null {
    const cleanUrl = url.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      this.showToast('Resource URL must start with http:// or https://', false);
      return null;
    }
    const idx = this.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return null;

    const proj = this.projects[idx];
    const resource: ProjectResource = {
      id: `res_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      title: title.trim() || cleanUrl.replace(/^https?:\/\//i, ''),
      url: cleanUrl,
      createdAt: Date.now(),
    };
    const updated = [...this.projects];
    updated[idx] = {
      ...proj,
      resources: [...(proj.resources ?? []), resource],
      updatedAt: Date.now(),
    };
    this.projects = updated;
    this.saveAndSyncProjects();
    this.showToast(`Added resource · ${resource.title}`, false);
    return resource;
  }

  deleteProjectResource(projectId: string, resourceId: string) {
    const idx = this.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return;
    const proj = this.projects[idx];
    const currentResources = proj.resources ?? [];
    if (!currentResources.some((r) => r.id === resourceId)) return;

    const previousProjects = toJS(this.projects);
    const updated = [...this.projects];
    updated[idx] = {
      ...proj,
      resources: currentResources.filter((r) => r.id !== resourceId),
      updatedAt: Date.now(),
    };
    this.projects = updated;
    this.undoStack = [
      ...this.undoStack.slice(-24),
      { label: 'Removed project resource', previousIssues: [], previousProjects },
    ];
    this.saveAndSyncProjects();
    this.showToast('Removed project resource', true);
  }

  moveMilestone(projectId: string, milestoneId: string, direction: -1 | 1) {
    const idx = this.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return;
    const proj = this.projects[idx];
    const msIdx = proj.milestones.findIndex((m) => m.id === milestoneId);
    if (msIdx === -1) return;
    const targetIdx = msIdx + direction;
    if (targetIdx < 0 || targetIdx >= proj.milestones.length) return;
    const nextMilestones = [...proj.milestones];
    const [item] = nextMilestones.splice(msIdx, 1);
    nextMilestones.splice(targetIdx, 0, item);
    const updated = [...this.projects];
    updated[idx] = {
      ...proj,
      milestones: nextMilestones,
      updatedAt: Date.now(),
    };
    this.projects = updated;
    this.saveAndSyncProjects();
  }

  toggleLabelOnProject(projectId: string, labelId: string) {
    const proj = this.projectsById.get(projectId);
    if (!proj) return;
    const has = proj.labels.includes(labelId);
    const targetLabel = this.labelsById.get(labelId);
    const group = targetLabel?.groupId
      ? this.labelGroupsById.get(targetLabel.groupId) ?? null
      : null;
    const exclusiveSiblingIds =
      group && group.exclusive
        ? new Set(
            this.labels
              .filter((l) => l.groupId === group.id && l.id !== labelId)
              .map((l) => l.id)
          )
        : null;

    let nextLabels: string[];
    if (has) {
      nextLabels = proj.labels.filter((id) => id !== labelId);
    } else {
      const base =
        exclusiveSiblingIds && exclusiveSiblingIds.size > 0
          ? proj.labels.filter((id) => !exclusiveSiblingIds.has(id))
          : proj.labels;
      nextLabels = [...base, labelId];
    }
    this.updateProject(projectId, { labels: nextLabels });
    const lblName = targetLabel?.name ?? 'label';
    this.showToast(
      `${has ? 'Removed' : 'Added'} ${lblName} · ${proj.name}`,
      false
    );
  }

  deleteProject(projectId: string) {
    const target = this.projectsById.get(projectId);
    if (!target) return;

    const previousProjects = toJS(this.projects);
    const previousCustomViews = toJS(this.customViews);
    const previousAdHocFilters = toJS(this.adHocFilters);
    const previousActiveView = {
      activeView: this.activeView,
      activeProjectId: this.activeProjectId,
      activeCustomViewId: this.activeCustomViewId,
    };
    const previousIssues: IssueData[] = [];

    this.projects = this.projects.filter((p) => p.id !== projectId);
    if (this.isFavorited('project', projectId)) {
      this.favorites = this.favorites.filter(
        (f) => !(f.kind === 'project' && f.id === projectId)
      );
      this.saveAndSyncFavorites();
    }
    const now = Date.now();
    for (const issue of this.issuesById.values()) {
      if (issue.projectId === projectId) {
        previousIssues.push(issue.toJSON());
        issue.projectId = null;
        issue.milestoneId = null;
        issue.updatedAt = now;
        this.dirtyQueue.set(issue.id, issue.toJSON());
      }
    }

    // Prune orphaned project filter rules
    const nextAdHoc = this.adHocFilters.filter(
      (r) => !(r.field === 'project' && r.value === projectId)
    );
    const adHocChanged = nextAdHoc.length !== this.adHocFilters.length;
    if (adHocChanged) {
      this.adHocFilters = nextAdHoc;
    }

    let customViewsChanged = false;
    const nextViews = this.customViews.map((v) => {
      const pruned = v.filters.filter(
        (r) => !(r.field === 'project' && r.value === projectId)
      );
      if (pruned.length !== v.filters.length) {
        customViewsChanged = true;
        return { ...v, filters: pruned };
      }
      return v;
    });
    if (customViewsChanged) {
      this.customViews = nextViews;
      this.saveAndSyncCustomViews();
    }

    if (this.activeView === 'project' && this.activeProjectId === projectId) {
      this.setView('projects');
    }

    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `Deleted project ${target.name}`,
        previousIssues,
        previousProjects,
        previousCustomViews: customViewsChanged ? previousCustomViews : undefined,
        previousAdHocFilters: adHocChanged ? previousAdHocFilters : undefined,
        previousActiveView,
      },
    ];

    this.reconcileProjectCursor();
    this.reconcileSelectionAndCursor();
    this.scheduleFlush();
    this.saveAndSyncProjects();
    this.showToast(`Deleted project ${target.name}`, true);
  }

  createMilestone(
    projectId: string,
    input: { title: string; description?: string; targetDate?: number | null }
  ): ProjectMilestone | null {
    const trimmed = input.title.trim();
    if (!trimmed) return null;
    const idx = this.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return null;

    const milestone: ProjectMilestone = {
      id: `ms_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      title: trimmed,
      description: input.description?.trim() ?? '',
      targetDate: input.targetDate ?? null,
      completed: false,
    };

    const updated = [...this.projects];
    updated[idx] = {
      ...updated[idx],
      milestones: [...updated[idx].milestones, milestone],
      updatedAt: Date.now(),
    };
    this.projects = updated;
    this.saveAndSyncProjects();
    this.showToast(`Added milestone ${trimmed}`, false);
    return milestone;
  }

  updateMilestone(
    projectId: string,
    milestoneId: string,
    patch: Partial<Pick<ProjectMilestone, 'title' | 'description' | 'targetDate' | 'completed'>>
  ) {
    const idx = this.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return;
    const proj = this.projects[idx];
    const nextMilestones = proj.milestones.map((m) =>
      m.id === milestoneId
        ? {
            ...m,
            ...patch,
            title:
              patch.title !== undefined ? patch.title.trim() || m.title : m.title,
          }
        : m
    );
    const updated = [...this.projects];
    updated[idx] = {
      ...proj,
      milestones: nextMilestones,
      updatedAt: Date.now(),
    };
    this.projects = updated;
    this.saveAndSyncProjects();
  }

  deleteMilestone(projectId: string, milestoneId: string) {
    const idx = this.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return;
    const proj = this.projects[idx];
    const targetMs = proj.milestones.find((m) => m.id === milestoneId);
    if (!targetMs) return;

    const previousProjects = toJS(this.projects);
    const previousIssues: IssueData[] = [];

    const updated = [...this.projects];
    updated[idx] = {
      ...proj,
      milestones: proj.milestones.filter((m) => m.id !== milestoneId),
      updatedAt: Date.now(),
    };
    this.projects = updated;

    const now = Date.now();
    for (const issue of this.issuesById.values()) {
      if (issue.projectId === projectId && issue.milestoneId === milestoneId) {
        previousIssues.push(issue.toJSON());
        issue.milestoneId = null;
        issue.updatedAt = now;
        this.dirtyQueue.set(issue.id, issue.toJSON());
      }
    }

    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `Deleted milestone ${targetMs.title}`,
        previousIssues,
        previousProjects,
      },
    ];

    this.scheduleFlush();
    this.saveAndSyncProjects();
    this.showToast(`Deleted milestone ${targetMs.title}`, true);
  }

  // Domain Mutations: Custom Label Groups & Labels (Issue + Project Scopes)
  createLabelGroup(
    name: string,
    scope: LabelScope = 'issue',
    exclusive = true,
    domainId: string | null = null
  ): LabelGroupDef | null {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const validDomainId =
      domainId && this.domainsById.has(domainId) ? domainId : null;
    const group: LabelGroupDef = {
      id: `lgrp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      scope,
      domainId: validDomainId,
      exclusive,
    };
    this.labelGroups = [...this.labelGroups, group];
    this.saveAndSyncLabelGroups();
    this.showToast(`Created label group "${trimmed}"`, false);
    return group;
  }

  updateLabelGroup(
    id: string,
    patch: { name?: string; exclusive?: boolean; domainId?: string | null }
  ) {
    const idx = this.labelGroups.findIndex((g) => g.id === id);
    if (idx === -1) return;
    const current = this.labelGroups[idx];
    const nextDomainId =
      patch.domainId === undefined
        ? current.domainId ?? null
        : patch.domainId && this.domainsById.has(patch.domainId)
          ? patch.domainId
          : null;
    const next: LabelGroupDef = {
      ...current,
      name:
        patch.name !== undefined
          ? patch.name.trim() || current.name
          : current.name,
      domainId: nextDomainId,
      exclusive: patch.exclusive ?? current.exclusive,
    };
    const updated = [...this.labelGroups];
    updated[idx] = next;
    this.labelGroups = updated;
    this.saveAndSyncLabelGroups();
    // Enforce label-group domain consistency
    if (patch.domainId !== undefined && nextDomainId !== (current.domainId ?? null)) {
      let labelsChanged = false;
      this.labels = this.labels.map((l) => {
        if (l.groupId === id && (l.domainId ?? null) !== nextDomainId) {
          labelsChanged = true;
          return { ...l, domainId: nextDomainId };
        }
        return l;
      });
      if (labelsChanged) this.saveAndSyncLabels();
    }
    this.showToast(`Updated label group ${next.name}`, false);
  }

  deleteLabelGroup(id: string) {
    const target = this.labelGroupsById.get(id);
    if (!target) return;
    const previousLabelGroups = toJS(this.labelGroups);
    const previousLabels = toJS(this.labels);

    this.labelGroups = this.labelGroups.filter((g) => g.id !== id);
    let labelsChanged = false;
    this.labels = this.labels.map((l) => {
      if (l.groupId === id) {
        labelsChanged = true;
        return { ...l, groupId: null };
      }
      return l;
    });

    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `Deleted label group ${target.name}`,
        previousIssues: [],
        previousLabelGroups,
        previousLabels: labelsChanged ? previousLabels : undefined,
      },
    ];
    this.saveAndSyncLabelGroups();
    if (labelsChanged) this.saveAndSyncLabels();
    this.showToast(`Deleted label group ${target.name}`, true);
  }

  createLabel(
    name: string,
    color = '#5E6AD2',
    scope: LabelScope = 'issue',
    groupId: string | null = null,
    domainId: string | null = null
  ): LabelDef | null {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const grp = groupId ? this.labelGroupsById.get(groupId) : null;
    const validGroup = grp && grp.scope === scope ? grp.id : null;
    const resolvedDomainId = validGroup
      ? grp?.domainId ?? null
      : domainId && this.domainsById.has(domainId)
        ? domainId
        : null;
    const label: LabelDef = {
      id: `${scope === 'project' ? 'plbl' : 'lbl'}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      color,
      scope,
      domainId: resolvedDomainId,
      groupId: validGroup,
    };
    this.labels = [...this.labels, label];
    this.saveAndSyncLabels();
    this.showToast(`Created ${scope} label ${trimmed}`, false);
    return label;
  }

  updateLabel(
    id: string,
    patch: { name?: string; color?: string; groupId?: string | null; domainId?: string | null }
  ) {
    const idx = this.labels.findIndex((l) => l.id === id);
    if (idx === -1) return;
    const current = this.labels[idx];
    const targetGrp =
      patch.groupId === undefined
        ? current.groupId
          ? this.labelGroupsById.get(current.groupId)
          : null
        : patch.groupId
          ? this.labelGroupsById.get(patch.groupId)
          : null;
    const nextGroupId = targetGrp && targetGrp.scope === current.scope ? targetGrp.id : null;
    const nextDomainId = nextGroupId
      ? targetGrp?.domainId ?? null
      : patch.domainId === undefined
        ? current.domainId ?? null
        : patch.domainId && this.domainsById.has(patch.domainId)
          ? patch.domainId
          : null;
    const next: LabelDef = {
      ...current,
      name:
        patch.name !== undefined
          ? patch.name.trim() || current.name
          : current.name,
      color: patch.color ?? current.color,
      domainId: nextDomainId,
      groupId: nextGroupId,
    };
    const updated = [...this.labels];
    updated[idx] = next;
    this.labels = updated;
    this.saveAndSyncLabels();
    this.showToast(`Updated label ${next.name}`, false);
  }

  deleteLabel(id: string) {
    const target = this.labelsById.get(id);
    if (!target) return;

    const previousLabels = toJS(this.labels);
    const previousProjects = toJS(this.projects);
    const previousCustomViews = toJS(this.customViews);
    const previousAdHocFilters = toJS(this.adHocFilters);
    const previousIssues: IssueData[] = [];

    this.labels = this.labels.filter((l) => l.id !== id);
    const now = Date.now();
    for (const issue of this.issuesById.values()) {
      if (issue.labels.includes(id)) {
        previousIssues.push(issue.toJSON());
        issue.labels = issue.labels.filter((lid) => lid !== id);
        issue.updatedAt = now;
        this.dirtyQueue.set(issue.id, issue.toJSON());
      }
    }

    let projectsChanged = false;
    const nextProjects = this.projects.map((p) => {
      if (p.labels.includes(id)) {
        projectsChanged = true;
        return { ...p, labels: p.labels.filter((lid) => lid !== id), updatedAt: now };
      }
      return p;
    });
    if (projectsChanged) {
      this.projects = nextProjects;
      this.saveAndSyncProjects();
    }

    const nextAdHoc = this.adHocFilters.filter(
      (r) => !(r.field === 'label' && r.value === id)
    );
    const adHocChanged = nextAdHoc.length !== this.adHocFilters.length;
    if (adHocChanged) {
      this.adHocFilters = nextAdHoc;
    }

    let customViewsChanged = false;
    const nextViews = this.customViews.map((v) => {
      const pruned = v.filters.filter(
        (r) => !(r.field === 'label' && r.value === id)
      );
      if (pruned.length !== v.filters.length) {
        customViewsChanged = true;
        return { ...v, filters: pruned };
      }
      return v;
    });
    if (customViewsChanged) {
      this.customViews = nextViews;
      this.saveAndSyncCustomViews();
    }

    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `Deleted label ${target.name}`,
        previousIssues,
        previousLabels,
        previousProjects: projectsChanged ? previousProjects : undefined,
        previousCustomViews: customViewsChanged ? previousCustomViews : undefined,
        previousAdHocFilters: adHocChanged ? previousAdHocFilters : undefined,
      },
    ];

    this.reconcileSelectionAndCursor();
    this.scheduleFlush();
    this.saveAndSyncLabels();
    this.showToast(`Deleted label ${target.name}`, true);
  }

  // Domain Mutations: Custom Workflow Statuses (Category + Custom States)
  setStatusMoveOrdering(mode: StatusMoveOrdering) {
    this.statusMoveOrdering = mode;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('cadence_status_move_ordering', mode);
      } catch {
        // Ignore storage errors
      }
    }
  }

  createWorkflowState(input: {
    name: string;
    category: StatusCategory;
    domainId?: string;
    color?: string;
    description?: string;
  }): WorkflowStateDef | null {
    const trimmed = input.name.trim();
    if (!trimmed) return null;
    if (!STATUS_CATEGORY_META[input.category].allowAdd) {
      this.showToast(`Cannot add multiple ${STATUS_CATEGORY_META[input.category].label} statuses`, false);
      return null;
    }

    const resolvedDomainId =
      input.domainId && this.domainsById.has(input.domainId)
        ? input.domainId
        : this.defaultDomainId;
    const inCat = this.workflowStates.filter(
      (s) =>
        s.category === input.category &&
        (s.domainId ?? this.defaultDomainId) === resolvedDomainId
    );
    const maxPos = inCat.reduce((m, s) => Math.max(m, s.position), -1);
    const baseSlug = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24);
    const now = Date.now();
    let id = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      const randPart =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 8)
          : `${Math.random().toString(36).slice(2, 8)}${attempt.toString(36)}`;
      const candidate = `st_${baseSlug || 'custom'}_${now.toString(36).slice(-4)}${randPart}`;
      if (!this.workflowStatesById.has(candidate)) {
        id = candidate;
        break;
      }
    }
    if (!id) {
      let seq = this.workflowStates.length;
      while (this.workflowStatesById.has(`st_${baseSlug || 'custom'}_${seq}`)) seq++;
      id = `st_${baseSlug || 'custom'}_${seq}`;
    }

    const created: WorkflowStateDef = {
      id,
      name: trimmed,
      domainId: resolvedDomainId,
      color: input.color ?? STATUS_CATEGORY_META[input.category].defaultColor,
      category: input.category,
      position: maxPos + 1,
      description: input.description?.trim() || undefined,
      updatedAt: now,
    };

    this.workflowStates = [...this.workflowStates, created];
    this.saveAndSyncWorkflowStates();
    this.showToast(`Added status "${trimmed}"`, false);
    return created;
  }

  updateWorkflowState(
    id: string,
    patch: Partial<Pick<WorkflowStateDef, 'name' | 'color' | 'description' | 'category'>>
  ): boolean {
    const idx = this.workflowStates.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    const current = this.workflowStates[idx];
    const now = Date.now();

    let nextCategory = current.category;
    let nextPosition = current.position;
    if (patch.category && patch.category !== current.category) {
      if (this.workflowStatesByCategory(current.category).length <= 1) {
        this.showToast('Each category must keep at least one status', false);
        return false;
      }
      if (!STATUS_CATEGORY_META[patch.category].allowAdd) {
        this.showToast(`Cannot move into ${STATUS_CATEGORY_META[patch.category].label}`, false);
        return false;
      }
      nextCategory = patch.category;
      const inTarget = this.workflowStatesByCategory(nextCategory);
      nextPosition = inTarget.reduce((m, s) => Math.max(m, s.position), -1) + 1;
    }

    const nextName =
      patch.name !== undefined ? patch.name.trim() || current.name : current.name;
    const nextDesc =
      patch.description !== undefined
        ? patch.description.trim() || undefined
        : current.description;

    const isActiveDefaultCat =
      nextCategory === 'backlog' ||
      nextCategory === 'unstarted' ||
      nextCategory === 'started';
    const clearDefault = Boolean(current.isDefault && !isActiveDefaultCat);

    let updated = [...this.workflowStates];
    updated[idx] = {
      ...current,
      name: nextName,
      color: patch.color ?? current.color,
      category: nextCategory,
      position: nextPosition,
      description: nextDesc,
      isDefault: clearDefault ? undefined : current.isDefault,
      updatedAt: now,
    };

    if (clearDefault) {
      const replacement =
        updated.find((s) => s.category === 'unstarted') ??
        updated.find((s) => s.category === 'backlog') ??
        updated.find((s) => s.category === 'started');
      if (replacement) {
        updated = updated.map((s) =>
          s.id === replacement.id ? { ...s, isDefault: true, updatedAt: now } : s
        );
      }
    }

    this.workflowStates = updated;
    this.saveAndSyncWorkflowStates();
    this.showToast(`Updated status "${nextName}"`, false);
    return true;
  }

  moveWorkflowState(id: string, direction: -1 | 1): boolean {
    const target = this.workflowStatesById.get(id);
    if (!target) return false;
    const domainId = target.domainId ?? this.defaultDomainId;
    const inCat = this.workflowStatesByCategory(target.category, domainId);
    const curIdx = inCat.findIndex((s) => s.id === id);
    const nextIdx = curIdx + direction;
    if (curIdx === -1 || nextIdx < 0 || nextIdx >= inCat.length) return false;

    const now = Date.now();
    const reordered = [...inCat];
    const [item] = reordered.splice(curIdx, 1);
    reordered.splice(nextIdx, 0, item);
    const posById = new Map(reordered.map((s, idx) => [s.id, idx]));

    this.workflowStates = this.workflowStates.map((s) =>
      posById.has(s.id) ? { ...s, position: posById.get(s.id)!, updatedAt: now } : s
    );
    this.saveAndSyncWorkflowStates();
    return true;
  }

  setDefaultWorkflowState(id: string): boolean {
    const target = this.workflowStatesById.get(id);
    if (!target) return false;
    if (
      target.category !== 'unstarted' &&
      target.category !== 'backlog' &&
      target.category !== 'started'
    ) {
      this.showToast('Default issue status must belong to Backlog, Unstarted, or Started', false);
      return false;
    }
    const targetDomainId = target.domainId ?? this.defaultDomainId;
    const now = Date.now();
    this.workflowStates = this.workflowStates.map((s) => {
      if ((s.domainId ?? this.defaultDomainId) !== targetDomainId) return s;
      return {
        ...s,
        isDefault: s.id === id ? true : undefined,
        updatedAt: s.id === id || s.isDefault ? now : s.updatedAt,
      };
    });
    this.saveAndSyncWorkflowStates();
    this.showToast(`Set "${target.name}" as default status`, false);
    return true;
  }

  deleteWorkflowState(id: string): boolean {
    const target = this.workflowStatesById.get(id);
    if (!target) return false;
    const targetDomainId = target.domainId ?? this.defaultDomainId;
    const sameCat = this.workflowStatesByCategory(target.category, targetDomainId);
    if (sameCat.length <= 1) {
      this.showToast('Each category must keep at least one status', false);
      return false;
    }

    const removedState = toJS(target);
    const previousCustomViews = toJS(this.customViews);
    const previousAdHocFilters = toJS(this.adHocFilters);
    const previousIssues: IssueData[] = [];

    const remainingInCat = sameCat.filter((s) => s.id !== id);
    const fallback =
      remainingInCat.find((s) => s.isDefault) ?? remainingInCat[0];

    const now = Date.now();
    let promotedDefaultId: string | undefined;
    let nextStates = this.workflowStates.filter((s) => s.id !== id);
    if (target.isDefault) {
      promotedDefaultId = fallback.id;
      nextStates = nextStates.map((s) =>
        s.id === fallback.id ? { ...s, isDefault: true, updatedAt: now } : s
      );
    }
    this.workflowStates = nextStates;

    for (const issue of this.issuesById.values()) {
      if (issue.status === id) {
        previousIssues.push(issue.toJSON());
        issue.status = fallback.id;
        issue.updatedAt = now;
        this.dirtyQueue.set(issue.id, issue.toJSON());
      }
    }

    // Clean up dangling UI references to the deleted status ID
    this.collapsedGroups.delete(`status:${id}`);
    if (this.quickCreateDefaultStatus === id) {
      this.quickCreateDefaultStatus = null;
    }
    if (this.quickCreateDefaults?.status === id) {
      this.quickCreateDefaults = { ...this.quickCreateDefaults, status: null };
    }

    const remapFilterRules = (rules: FilterRule[]): { rules: FilterRule[]; changed: boolean } => {
      let changed = false;
      const seenValues = new Set<string>();
      const mapped: FilterRule[] = [];
      for (const r of rules) {
        if (r.field === 'status' && r.value === id) {
          changed = true;
          // For 'is_not', dropping the rule avoids hiding unrelated issues already in fallback.
          if (r.operator === 'is_not') {
            continue;
          }
          const key = `${r.operator}:${fallback.id}`;
          if (!seenValues.has(key)) {
            seenValues.add(key);
            mapped.push({ ...r, value: fallback.id });
          }
        } else {
          if (r.field === 'status') {
            const key = `${r.operator}:${r.value}`;
            if (seenValues.has(key)) {
              changed = true;
              continue;
            }
            seenValues.add(key);
          }
          mapped.push(r);
        }
      }
      return { rules: mapped, changed };
    };

    const adHocRemap = remapFilterRules(this.adHocFilters);
    if (adHocRemap.changed) {
      this.adHocFilters = adHocRemap.rules;
    }

    let customViewsChanged = false;
    const nextViews = this.customViews.map((v) => {
      const remapped = remapFilterRules(v.filters);
      if (remapped.changed) {
        customViewsChanged = true;
        return { ...v, filters: remapped.rules };
      }
      return v;
    });
    if (customViewsChanged) {
      this.customViews = nextViews;
      this.saveAndSyncCustomViews();
    }

    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `Deleted status ${target.name}`,
        previousIssues,
        workflowStateDelta: {
          removed: removedState,
          wasDefault: Boolean(target.isDefault),
          promotedDefaultId,
        },
        previousCustomViews: customViewsChanged ? previousCustomViews : undefined,
        previousAdHocFilters: adHocRemap.changed ? previousAdHocFilters : undefined,
      },
    ];

    this.reconcileSelectionAndCursor();
    // Flush reassigned issues BEFORE persisting workflowStates removal so a crash/other tab
    // never sees workflowStates without the deleted ID while issues still reference it.
    this.flushDirtyIssuesNow();
    this.saveAndSyncWorkflowStates();
    this.showToast(
      `Deleted "${target.name}" · moved ${previousIssues.length} issue${previousIssues.length === 1 ? '' : 's'} to ${fallback.name}`,
      true
    );
    return true;
  }

  createProjectStatus(input: {
    name: string;
    category: ProjectStatusCategory;
    color?: string;
    description?: string;
  }): ProjectStatusDef | null {
    const trimmed = input.name.trim();
    if (!trimmed) return null;
    const sameCat = this.projectStatusesByCategory(input.category);
    const maxPos = sameCat.reduce((acc, s) => Math.max(acc, s.position), -1);
    const id = toSlugId('ps', trimmed);
    const created: ProjectStatusDef = {
      id,
      name: trimmed,
      color: input.color ?? PROJECT_STATUS_CATEGORY_META[input.category].defaultColor,
      category: input.category,
      position: maxPos + 1,
      description: input.description?.trim() || undefined,
      updatedAt: Date.now(),
    };
    this.projectStatuses = [...this.projectStatuses, created];
    this.saveAndSyncProjectStatuses();
    this.showToast(`Created project status "${created.name}"`, false);
    return created;
  }

  updateProjectStatus(
    id: string,
    patch: Partial<Pick<ProjectStatusDef, 'name' | 'color' | 'description' | 'category'>>
  ): boolean {
    const target = this.projectStatusesById.get(id);
    if (!target) return false;
    const now = Date.now();
    this.projectStatuses = this.projectStatuses.map((s) => {
      if (s.id !== id) return s;
      const nextName =
        patch.name !== undefined ? patch.name.trim() || s.name : s.name;
      return {
        ...s,
        name: nextName,
        color: patch.color ?? s.color,
        category: patch.category ?? s.category,
        description:
          patch.description !== undefined
            ? patch.description.trim() || undefined
            : s.description,
        updatedAt: now,
      };
    });
    this.saveAndSyncProjectStatuses();
    return true;
  }

  moveProjectStatus(id: string, direction: -1 | 1): boolean {
    const target = this.projectStatusesById.get(id);
    if (!target) return false;
    const sameCat = this.projectStatusesByCategory(target.category);
    const idx = sameCat.findIndex((s) => s.id === id);
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= sameCat.length) return false;
    const reordered = [...sameCat];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);
    const posMap = new Map<string, number>();
    reordered.forEach((s, i) => posMap.set(s.id, i));
    const now = Date.now();
    this.projectStatuses = this.projectStatuses.map((s) =>
      posMap.has(s.id) ? { ...s, position: posMap.get(s.id)!, updatedAt: now } : s
    );
    this.saveAndSyncProjectStatuses();
    return true;
  }

  setDefaultProjectStatus(id: string): boolean {
    const target = this.projectStatusesById.get(id);
    if (!target) return false;
    const now = Date.now();
    this.projectStatuses = this.projectStatuses.map((s) => ({
      ...s,
      isDefault: s.id === id ? true : undefined,
      updatedAt: now,
    }));
    this.saveAndSyncProjectStatuses();
    this.showToast(`Default project status set to "${target.name}"`, false);
    return true;
  }

  deleteProjectStatus(id: string): boolean {
    const target = this.projectStatusesById.get(id);
    if (!target) return false;
    const sameCat = this.projectStatusesByCategory(target.category);
    if (sameCat.length <= 1) {
      this.showToast('Each category must keep at least one project status', false);
      return false;
    }

    const removed = toJS(target);
    const previousProjects = toJS(this.projects);
    const remainingInCat = sameCat.filter((s) => s.id !== id);
    const fallback = remainingInCat.find((s) => s.isDefault) ?? remainingInCat[0];
    const now = Date.now();

    let promotedDefaultId: string | undefined;
    let nextStatuses = this.projectStatuses.filter((s) => s.id !== id);
    if (target.isDefault) {
      promotedDefaultId = fallback.id;
      nextStatuses = nextStatuses.map((s) =>
        s.id === fallback.id ? { ...s, isDefault: true, updatedAt: now } : s
      );
    }
    this.projectStatuses = nextStatuses;

    let movedCount = 0;
    this.projects = this.projects.map((p) => {
      if (p.status === id) {
        movedCount++;
        return { ...p, status: fallback.id, updatedAt: now };
      }
      return p;
    });

    this.undoStack = [
      ...this.undoStack.slice(-24),
      {
        label: `Deleted project status ${target.name}`,
        previousIssues: [],
        previousProjects: movedCount > 0 ? previousProjects : undefined,
        projectStatusDelta: {
          removed,
          wasDefault: Boolean(target.isDefault),
          promotedDefaultId,
        },
      },
    ];

    if (movedCount > 0) this.saveAndSyncProjects();
    this.saveAndSyncProjectStatuses();
    this.showToast(
      `Deleted "${target.name}"${movedCount > 0 ? ` · moved ${movedCount} project${movedCount === 1 ? '' : 's'} to ${fallback.name}` : ''}`,
      true
    );
    return true;
  }

  undo(): boolean {
    if (this.undoStack.length === 0) return false;
    const entry = this.undoStack[this.undoStack.length - 1];
    this.undoStack = this.undoStack.slice(0, -1);

    if (entry.createdIds && entry.createdIds.length > 0) {
      for (const id of entry.createdIds) {
        this.issuesById.delete(id);
        this.dirtyQueue.delete(id);
        this.selectedIds.delete(id);
        if (this.openIssueId === id) this.openIssueId = null;
      }
      deleteIssuesBatch(entry.createdIds).catch((err) => {
        this.handlePersistError('undone issues', err);
      });
      this.syncChannel.post({
        type: 'DELETE_ISSUES',
        ids: entry.createdIds,
        senderId: TAB_SENDER_ID,
      });
    }

    if (entry.previousDomains) {
      this.domains = resolveDomainList(entry.previousDomains, DEFAULT_DOMAINS);
      this.saveAndSyncDomains();
    }

    if (entry.previousProjects) {
      this.projects = entry.previousProjects.map(normalizeProject);
      this.saveAndSyncProjects();
      this.reconcileProjectCursor();
    }

    if (entry.workflowStateDelta) {
      const { removed, wasDefault, promotedDefaultId } = entry.workflowStateDelta;
      const existingIdx = this.workflowStates.findIndex((s) => s.id === removed.id);
      const next =
        existingIdx === -1
          ? [...this.workflowStates, normalizeWorkflowState(removed)]
          : [...this.workflowStates];
      if (wasDefault) {
        this.workflowStates = next.map((s) => {
          if (s.id === removed.id) return { ...s, isDefault: true, updatedAt: Date.now() };
          if (promotedDefaultId && s.id === promotedDefaultId) {
            return { ...s, isDefault: undefined, updatedAt: Date.now() };
          }
          return s;
        });
      } else {
        this.workflowStates = next;
      }
      this.saveAndSyncWorkflowStates();
    } else if (entry.previousWorkflowStates) {
      this.workflowStates = entry.previousWorkflowStates.map((s, idx) =>
        normalizeWorkflowState(s, idx)
      );
      this.saveAndSyncWorkflowStates();
    }

    if (entry.projectStatusDelta) {
      const { removed, wasDefault, promotedDefaultId } = entry.projectStatusDelta;
      const exists = this.projectStatuses.some((s) => s.id === removed.id);
      const next = exists
        ? [...this.projectStatuses]
        : [...this.projectStatuses, normalizeProjectStatus(removed)];
      if (wasDefault) {
        this.projectStatuses = next.map((s) => {
          if (s.id === removed.id) return { ...s, isDefault: true, updatedAt: Date.now() };
          if (promotedDefaultId && s.id === promotedDefaultId) {
            return { ...s, isDefault: undefined, updatedAt: Date.now() };
          }
          return s;
        });
      } else {
        this.projectStatuses = next;
      }
      this.saveAndSyncProjectStatuses();
    } else if (entry.previousProjectStatuses) {
      this.projectStatuses = resolveProjectStatusList(entry.previousProjectStatuses);
      this.saveAndSyncProjectStatuses();
    }

    if (entry.previousLabelGroups) {
      this.labelGroups = entry.previousLabelGroups.map(normalizeLabelGroup);
      this.saveAndSyncLabelGroups();
    }

    if (entry.previousLabels) {
      this.labels = entry.previousLabels.map(normalizeLabel);
      this.saveAndSyncLabels();
    }

    if (entry.previousCustomViews) {
      this.customViews = entry.previousCustomViews;
      this.saveAndSyncCustomViews();
    }

    if (entry.previousAdHocFilters) {
      this.adHocFilters = entry.previousAdHocFilters;
    }

    if (entry.previousActiveView) {
      this.activeView = entry.previousActiveView.activeView;
      this.activeProjectId = entry.previousActiveView.activeProjectId;
      this.activeCustomViewId = entry.previousActiveView.activeCustomViewId;
    }

    for (const prev of entry.previousIssues) {
      const existing = this.issuesById.get(prev.id);
      if (existing) {
        existing.applyData(prev);
        this.dirtyQueue.set(prev.id, existing.toJSON());
      } else {
        const restored = new IssueModel(prev, this);
        this.issuesById.set(prev.id, restored);
        this.dirtyQueue.set(prev.id, restored.toJSON());
      }
      if (prev.number > this.maxNumber) this.maxNumber = prev.number;
    }

    this.reconcileSelectionAndCursor();
    if (entry.previousIssues.length > 0) {
      this.scheduleFlush();
    }
    this.showToast(`Undid: ${entry.label}`, false);
    return true;
  }

  // Quick Copy & Deep-Link Helpers
  copyText(text: string, label: string) {
    const finish = () => this.showToast(`Copied ${label}`, false);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(text)
        .then(finish)
        .catch(() => this.fallbackCopy(text, label));
    } else {
      this.fallbackCopy(text, label);
    }
  }

  private fallbackCopy(text: string, label: string) {
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      this.showToast(`Copied ${label}`, false);
    } catch {
      this.showToast('Clipboard unavailable', false);
    }
  }

  getIssueBranchName(issue: IssueModel): string {
    const slug = issue.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 44);
    return `${issue.identifier.toLowerCase()}${slug ? `-${slug}` : ''}`;
  }

  getIssueShareUrl(issue: IssueModel): string {
    if (typeof window === 'undefined') return `#issue=${issue.identifier}`;
    return `${window.location.origin}${window.location.pathname}#issue=${encodeURIComponent(issue.identifier)}`;
  }

  copyIssueId(id: string) {
    const issue = this.issuesById.get(id);
    if (!issue) return;
    this.copyText(issue.identifier, issue.identifier);
  }

  copyIssueBranch(id: string) {
    const issue = this.issuesById.get(id);
    if (!issue) return;
    this.copyText(this.getIssueBranchName(issue), 'git branch name');
  }

  copyIssueUrl(id: string) {
    const issue = this.issuesById.get(id);
    if (!issue) return;
    this.copyText(this.getIssueShareUrl(issue), 'issue link');
  }

  exportWorkspaceJson(): WorkspaceSnapshot {
    const configs: Record<string, ViewDisplayConfig> = {};
    for (const [k, v] of this.viewConfigs.entries()) {
      configs[k] = toJS(v);
    }
    return {
      version: 2,
      exportedAt: Date.now(),
      domains: toJS(this.domains),
      projects: toJS(this.projects),
      workflowStates: toJS(this.workflowStates),
      projectStatuses: toJS(this.projectStatuses),
      labels: toJS(this.labels),
      labelGroups: toJS(this.labelGroups),
      favorites: toJS(this.favorites),
      customViews: toJS(this.customViews),
      viewConfigs: configs,
      issueTemplates: toJS(this.issueTemplates),
      projectTemplates: toJS(this.projectTemplates),
      issues: this.allIssuesSorted.map((i) => i.toJSON()),
    };
  }

  async importWorkspaceJson(rawSnapshot: unknown) {
    const snapshot = validateWorkspaceSnapshot(rawSnapshot);
    const domains = resolveDomainList(snapshot.domains, DEFAULT_DOMAINS);
    const projects = snapshot.projects.map(normalizeProject);
    const workflowStates =
      snapshot.workflowStates && snapshot.workflowStates.length > 0
        ? snapshot.workflowStates.map((s, idx) => normalizeWorkflowState(s, idx))
        : DEFAULT_WORKFLOW_STATES.map((s, idx) => normalizeWorkflowState(s, idx));
    const labels =
      snapshot.labels !== undefined
        ? snapshot.labels.map(normalizeLabel)
        : [...ALL_DEFAULT_LABELS];
    const labelGroups =
      snapshot.labelGroups !== undefined
        ? snapshot.labelGroups.map(normalizeLabelGroup)
        : [...DEFAULT_LABEL_GROUPS];
    const favorites = snapshot.favorites ?? [];
    const customViews = snapshot.customViews ?? [];
    const viewConfigs = snapshot.viewConfigs ?? {};
    const issueTemplates = snapshot.issueTemplates
      ? snapshot.issueTemplates.map(normalizeIssueTemplate)
      : toJS(this.issueTemplates);
    const projectTemplates = snapshot.projectTemplates
      ? snapshot.projectTemplates.map(normalizeProjectTemplate)
      : toJS(this.projectTemplates);
    const issues = snapshot.issues.map(normalizeIssueData);

    this.dirtyQueue.clear();
    this.undoStack = [];
    this.openIssueId = null;
    this.contextMenu = null;
    this.selectedIds.clear();
    this.cancelInlineRename();
    const projectStatuses = resolveProjectStatusList(snapshot.projectStatuses);
    await replaceWorkspaceDatabase(
      issues,
      projects,
      labels,
      customViews,
      viewConfigs,
      labelGroups,
      favorites,
      workflowStates,
      issueTemplates,
      projectTemplates,
      projectStatuses,
      domains
    );
    runInAction(() => {
      this.hydrate(
        issues,
        projects,
        labels,
        customViews,
        viewConfigs,
        labelGroups,
        favorites,
        workflowStates,
        issueTemplates,
        projectTemplates,
        projectStatuses,
        domains
      );
      this.showToast(`Imported ${issues.length} issues`, false);
    });
    this.syncChannel.post({
      type: 'REPLACE_WORKSPACE',
      issues,
      domains,
      projects,
      workflowStates,
      projectStatuses,
      labels,
      labelGroups,
      favorites,
      customViews,
      viewConfigs,
      issueTemplates,
      projectTemplates,
      senderId: TAB_SENDER_ID,
    });
  }

  async clearToEmptyWorkspace() {
    this.dirtyQueue.clear();
    this.undoStack = [];
    this.openIssueId = null;
    this.contextMenu = null;
    this.selectedIds.clear();
    this.cancelInlineRename();
    this.activeDomainId = null;
    const emptyProjects = [...DEFAULT_PROJECTS];
    const defaultStates = DEFAULT_WORKFLOW_STATES.map((s) => ({ ...s }));
    const defaultLabels = [...ALL_DEFAULT_LABELS];
    const defaultLabelGroups = [...DEFAULT_LABEL_GROUPS];
    const defaultDomains = DEFAULT_DOMAINS.map((d) => ({ ...d, nextIssueNumber: 1 }));
    await replaceWorkspaceDatabase(
      [],
      emptyProjects,
      defaultLabels,
      [],
      {},
      defaultLabelGroups,
      [],
      defaultStates,
      DEFAULT_ISSUE_TEMPLATES,
      DEFAULT_PROJECT_TEMPLATES,
      DEFAULT_PROJECT_STATUSES,
      defaultDomains
    );
    runInAction(() => {
      this.hydrate(
        [],
        emptyProjects,
        defaultLabels,
        [],
        {},
        defaultLabelGroups,
        [],
        defaultStates,
        DEFAULT_ISSUE_TEMPLATES,
        DEFAULT_PROJECT_TEMPLATES,
        DEFAULT_PROJECT_STATUSES,
        defaultDomains
      );
      this.showToast('Cleared workspace for solo use', false);
    });
    this.syncChannel.post({
      type: 'REPLACE_WORKSPACE',
      issues: [],
      projects: emptyProjects,
      workflowStates: defaultStates,
      labels: defaultLabels,
      labelGroups: defaultLabelGroups,
      favorites: [],
      customViews: [],
      viewConfigs: {},
      domains: defaultDomains,
      senderId: TAB_SENDER_ID,
    });
  }

  async restoreSeedWorkspace() {
    this.dirtyQueue.clear();
    this.undoStack = [];
    this.openIssueId = null;
    this.contextMenu = null;
    this.selectedIds.clear();
    this.cancelInlineRename();
    this.activeDomainId = null;
    const seeded = generateSeedIssues(1000);
    const defaultStates = DEFAULT_WORKFLOW_STATES.map((s) => ({ ...s }));
    const defaultDomains = DEFAULT_DOMAINS.map((d) => ({ ...d }));
    await replaceWorkspaceDatabase(
      seeded,
      DEFAULT_PROJECTS,
      ALL_DEFAULT_LABELS,
      [],
      {},
      DEFAULT_LABEL_GROUPS,
      [],
      defaultStates,
      DEFAULT_ISSUE_TEMPLATES,
      DEFAULT_PROJECT_TEMPLATES,
      DEFAULT_PROJECT_STATUSES,
      defaultDomains
    );
    runInAction(() => {
      this.hydrate(
        seeded,
        DEFAULT_PROJECTS,
        ALL_DEFAULT_LABELS,
        [],
        {},
        DEFAULT_LABEL_GROUPS,
        [],
        defaultStates,
        DEFAULT_ISSUE_TEMPLATES,
        DEFAULT_PROJECT_TEMPLATES,
        DEFAULT_PROJECT_STATUSES,
        defaultDomains
      );
      this.showToast('Loaded 1,000 sample issues', false);
    });
    this.syncChannel.post({
      type: 'REPLACE_WORKSPACE',
      issues: seeded,
      projects: DEFAULT_PROJECTS,
      workflowStates: defaultStates,
      labels: ALL_DEFAULT_LABELS,
      labelGroups: DEFAULT_LABEL_GROUPS,
      favorites: [],
      customViews: [],
      viewConfigs: {},
      domains: defaultDomains,
      senderId: TAB_SENDER_ID,
    });
  }

  // Sprint 8: Local Disk Folder Sync (Git-Ready Markdown + JSON) & E2EE Web Crypto Vault
  setVaultPassphrase(passphrase: string | null) {
    const trimmed = passphrase?.trim() ?? '';
    this.vaultPassphraseValue = trimmed || null;
    this.hasVaultPassphrase = Boolean(this.vaultPassphraseValue);
  }

  setFolderAutoSync(enabled: boolean) {
    this.folderAutoSync = enabled;
    saveMetaValue('syncFolderAuto', enabled).catch((err) => {
      this.handlePersistError('auto-sync preference', err);
    });
    if (enabled && this.savedFolderHandle) {
      this.scheduleFolderAutoSync();
    }
  }

  async connectSyncFolder(): Promise<boolean> {
    try {
      const handle = await pickSyncDirectory();
      const ok = await verifyDirectoryPermission(handle, 'readwrite');
      if (!ok) {
        this.lastSyncError = 'Folder write permission was not granted';
        this.syncStatus = 'error';
        return false;
      }
      this.savedFolderHandle = handle;
      this.connectedFolderName = handle.name;
      this.lastSyncError = null;
      await saveMetaValue('syncFolderHandle', handle);

      const pulled = await pullWorkspaceFromDirectory(
        handle,
        this.vaultPassphraseValue
      );
      if (pulled.snapshot) {
        await this.mergeRemoteSnapshot(pulled.snapshot, handle.name);
      }
      await this.pushFolderSync(true);
      this.showToast(`Connected folder "${handle.name}"`, false);
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return false;
      }
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not connect local folder';
      runInAction(() => {
        this.lastSyncError = msg;
        this.syncStatus = 'error';
      });
      this.showToast(msg, false);
      return false;
    }
  }

  async reconnectSavedFolder(): Promise<boolean> {
    if (!this.savedFolderHandle) return false;
    try {
      const ok = await verifyDirectoryPermission(
        this.savedFolderHandle,
        'readwrite'
      );
      if (!ok) {
        this.lastSyncError = 'Permission declined for saved folder';
        this.syncStatus = 'error';
        return false;
      }
      this.lastSyncError = null;
      await this.pushFolderSync(false);
      return true;
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not access saved folder';
      runInAction(() => {
        this.lastSyncError = msg;
        this.syncStatus = 'error';
      });
      return false;
    }
  }

  async disconnectSyncFolder() {
    if (this.folderSyncTimer !== null) {
      window.clearTimeout(this.folderSyncTimer);
      this.folderSyncTimer = null;
    }
    this.savedFolderHandle = null;
    this.connectedFolderName = null;
    this.folderAutoSync = false;
    this.syncStatus = 'idle';
    this.lastSyncError = null;
    await saveMetaValue('syncFolderHandle', null);
    await saveMetaValue('syncFolderAuto', false);
    this.showToast('Disconnected local sync folder', false);
  }

  async pushFolderSync(silent = false): Promise<boolean> {
    if (!this.savedFolderHandle) return false;
    runInAction(() => {
      this.syncStatus = 'syncing';
      this.lastSyncError = null;
    });
    try {
      const ok = await verifyDirectoryPermission(
        this.savedFolderHandle,
        'readwrite'
      );
      if (!ok) {
        throw new Error('Folder permission required — click Reconnect');
      }
      const snapshot = this.exportWorkspaceJson();
      const nextRev = this.vaultRevision + 1;
      const res = await pushWorkspaceToDirectory(
        this.savedFolderHandle,
        snapshot,
        {
          passphrase: this.vaultPassphraseValue,
          revision: nextRev,
        }
      );
      const now = Date.now();
      await saveMetaValue('syncLastAt', now);
      if (res.vaultWritten) {
        await saveMetaValue('vaultRevision', nextRev);
      }
      runInAction(() => {
        this.syncStatus = 'synced';
        this.lastSyncedAt = now;
        if (res.vaultWritten) this.vaultRevision = nextRev;
      });
      if (!silent) {
        this.showToast(
          `Synced ${snapshot.issues.length} issues to "${this.savedFolderHandle.name}"`,
          false
        );
      }
      return true;
    } catch (err) {
      const msg =
        err instanceof Error && err.message ? err.message : 'Folder sync failed';
      runInAction(() => {
        this.syncStatus = 'error';
        this.lastSyncError = msg;
      });
      if (!silent) {
        this.showToast(msg, false);
      }
      return false;
    }
  }

  async pullAndMergeFolderSync(): Promise<boolean> {
    if (!this.savedFolderHandle) return false;
    runInAction(() => {
      this.syncStatus = 'syncing';
      this.lastSyncError = null;
    });
    try {
      const ok = await verifyDirectoryPermission(
        this.savedFolderHandle,
        'readwrite'
      );
      if (!ok) {
        throw new Error('Folder permission required — click Reconnect');
      }
      const pulled = await pullWorkspaceFromDirectory(
        this.savedFolderHandle,
        this.vaultPassphraseValue
      );
      if (!pulled.snapshot) {
        this.showToast('No workspace snapshot found in folder yet', false);
        runInAction(() => {
          this.syncStatus = 'idle';
        });
        return false;
      }
      await this.mergeRemoteSnapshot(pulled.snapshot, this.savedFolderHandle.name);
      const now = Date.now();
      await saveMetaValue('syncLastAt', now);
      runInAction(() => {
        this.syncStatus = 'synced';
        this.lastSyncedAt = now;
      });
      return true;
    } catch (err) {
      const msg =
        err instanceof Error && err.message ? err.message : 'Folder pull failed';
      runInAction(() => {
        this.syncStatus = 'error';
        this.lastSyncError = msg;
      });
      this.showToast(msg, false);
      return false;
    }
  }

  async mergeRemoteSnapshot(remote: WorkspaceSnapshot, sourceLabel: string) {
    const local = this.exportWorkspaceJson();
    const summary = mergeWorkspaceSnapshots(local, remote);
    const {
      issues,
      projects,
      workflowStates = local.workflowStates ?? DEFAULT_WORKFLOW_STATES,
      projectStatuses = local.projectStatuses ?? DEFAULT_PROJECT_STATUSES,
      labels = ALL_DEFAULT_LABELS,
      labelGroups = local.labelGroups ?? DEFAULT_LABEL_GROUPS,
      favorites = local.favorites ?? [],
      customViews = [],
      viewConfigs = {},
      issueTemplates = local.issueTemplates,
      projectTemplates = local.projectTemplates,
      domains = local.domains ?? DEFAULT_DOMAINS,
    } = summary.merged;

    this.dirtyQueue.clear();
    this.undoStack = [];
    this.openIssueId = null;
    this.contextMenu = null;
    this.selectedIds.clear();
    this.cancelInlineRename();

    await replaceWorkspaceDatabase(
      issues,
      projects,
      labels,
      customViews,
      viewConfigs,
      labelGroups,
      favorites,
      workflowStates,
      issueTemplates,
      projectTemplates,
      projectStatuses,
      domains
    );
    runInAction(() => {
      this.hydrate(
        issues,
        projects,
        labels,
        customViews,
        viewConfigs,
        labelGroups,
        favorites,
        workflowStates,
        issueTemplates,
        projectTemplates,
        projectStatuses,
        domains
      );
      const changes =
        summary.addedIssues +
        summary.updatedIssues +
        summary.addedProjects +
        summary.updatedProjects;
      this.showToast(
        changes > 0
          ? `Merged from ${sourceLabel}: +${summary.addedIssues} new, ${summary.updatedIssues} updated`
          : `In sync with ${sourceLabel}`,
        false
      );
    });
    this.syncChannel.post({
      type: 'REPLACE_WORKSPACE',
      issues,
      projects,
      workflowStates,
      labels,
      labelGroups,
      favorites,
      customViews,
      viewConfigs,
      senderId: TAB_SENDER_ID,
    });
  }

  async exportEncryptedVault(passphrase: string) {
    const snapshot = this.exportWorkspaceJson();
    const nextRev = this.vaultRevision + 1;
    const envelope = await encryptWorkspaceVault(snapshot, passphrase, nextRev);
    await saveMetaValue('vaultRevision', nextRev);
    runInAction(() => {
      this.vaultRevision = nextRev;
    });
    return envelope;
  }

  async importEncryptedVault(
    raw: unknown,
    passphrase: string,
    mode: 'merge' | 'replace'
  ) {
    const decrypted = await decryptWorkspaceVault(raw, passphrase);
    if (mode === 'replace') {
      await this.importWorkspaceJson(decrypted.snapshot);
    } else {
      await this.mergeRemoteSnapshot(decrypted.snapshot, 'encrypted vault');
    }
    runInAction(() => {
      if (decrypted.revision > this.vaultRevision) {
        this.vaultRevision = decrypted.revision;
      }
    });
  }
}

export const workspaceStore = new WorkspaceStore();
