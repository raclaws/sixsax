import {
  ALL_DEFAULT_LABELS,
  createDefaultViewDisplay,
  DEFAULT_DOMAIN_ID,
  DEFAULT_DOMAINS,
  DEFAULT_ISSUE_TEMPLATES,
  DEFAULT_LABEL_GROUPS,
  DEFAULT_PROJECT_LABELS,
  DEFAULT_PROJECT_STATUSES,
  DEFAULT_PROJECT_TEMPLATES,
  DEFAULT_PROJECTS,
  DEFAULT_WORKFLOW_STATES,
  generateSeedIssues,
} from '../data/seed';
import {
  isValidDomainKey,
  normalizeDomain,
  normalizeProjectStatus,
  resolveDomainList,
  resolveProjectStatusList,
} from './storeHelpers';
import {
  CustomView,
  DomainDef,
  FavoriteItem,
  IssueData,
  IssuePriority,
  IssueStatus,
  IssueTemplate,
  LabelDef,
  LabelGroupDef,
  Project,
  ProjectHealth,
  ProjectResource,
  ProjectStatusDef,
  ProjectTemplate,
  ProjectUpdate,
  StatusCategory,
  ViewDisplayConfig,
  WorkflowStateDef,
  WorkspaceSnapshot,
} from '../types/issue';

const DB_NAME = 'cadence_solo_v1';
const DB_VERSION = 2;
const ISSUES_STORE = 'issues';
const META_STORE = 'meta';
const CHANNEL_NAME = 'cadence_solo_sync_v1';

const VALID_ISSUE_STATUSES = new Set<IssueStatus>([
  'triage',
  'backlog',
  'todo',
  'in_progress',
  'done',
  'canceled',
]);

const VALID_STATUS_CATEGORIES = new Set<StatusCategory>([
  'triage',
  'backlog',
  'unstarted',
  'started',
  'completed',
  'canceled',
]);

const VALID_PRIORITIES = new Set<IssuePriority>([
  'urgent',
  'high',
  'medium',
  'low',
  'none',
]);

export type SyncMessage =
  | { type: 'UPSERT_ISSUES'; issues: IssueData[]; senderId: string }
  | { type: 'DELETE_ISSUES'; ids: string[]; senderId: string }
  | { type: 'SYNC_DOMAINS'; domains: DomainDef[]; senderId: string }
  | { type: 'SYNC_PROJECTS'; projects: Project[]; senderId: string }
  | { type: 'SYNC_WORKFLOW_STATES'; workflowStates: WorkflowStateDef[]; senderId: string }
  | { type: 'SYNC_PROJECT_STATUSES'; projectStatuses: ProjectStatusDef[]; senderId: string }
  | { type: 'SYNC_LABELS'; labels: LabelDef[]; senderId: string }
  | { type: 'SYNC_LABEL_GROUPS'; labelGroups: LabelGroupDef[]; senderId: string }
  | { type: 'SYNC_FAVORITES'; favorites: FavoriteItem[]; senderId: string }
  | { type: 'SYNC_CUSTOM_VIEWS'; customViews: CustomView[]; senderId: string }
  | {
      type: 'SYNC_VIEW_CONFIGS';
      viewConfigs: Record<string, ViewDisplayConfig>;
      senderId: string;
    }
  | {
      type: 'SYNC_TEMPLATES';
      issueTemplates: IssueTemplate[];
      projectTemplates: ProjectTemplate[];
      senderId: string;
    }
  | {
      type: 'REPLACE_WORKSPACE';
      issues: IssueData[];
      domains?: DomainDef[];
      projects: Project[];
      workflowStates?: WorkflowStateDef[];
      projectStatuses?: ProjectStatusDef[];
      labels: LabelDef[];
      labelGroups?: LabelGroupDef[];
      favorites?: FavoriteItem[];
      customViews?: CustomView[];
      viewConfigs?: Record<string, ViewDisplayConfig>;
      issueTemplates?: IssueTemplate[];
      projectTemplates?: ProjectTemplate[];
      senderId: string;
    };

export const TAB_SENDER_ID =
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `tab_${Math.random().toString(36).slice(2)}`;

let dbPromise: Promise<IDBDatabase> | null = null;

export function normalizeLabelGroup(
  raw: Partial<LabelGroupDef> & { id: string; name: string }
): LabelGroupDef {
  return {
    id: raw.id,
    name: raw.name,
    scope: raw.scope === 'project' ? 'project' : 'issue',
    domainId: typeof raw.domainId === 'string' && raw.domainId.trim() ? raw.domainId : null,
    exclusive: raw.exclusive ?? true,
  };
}

export function normalizeWorkflowState(
  raw: Partial<WorkflowStateDef> & { id: string; name: string },
  fallbackIndex = 0
): WorkflowStateDef {
  const category: StatusCategory = VALID_STATUS_CATEGORIES.has(
    raw.category as StatusCategory
  )
    ? (raw.category as StatusCategory)
    : 'unstarted';
  return {
    id: raw.id,
    name: raw.name.trim() || raw.id,
    color: typeof raw.color === 'string' && raw.color ? raw.color : '#A1A1AA',
    category,
    position:
      typeof raw.position === 'number' && Number.isFinite(raw.position)
        ? raw.position
        : fallbackIndex,
    domainId:
      typeof raw.domainId === 'string' && raw.domainId.trim()
        ? raw.domainId
        : DEFAULT_DOMAIN_ID,
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : undefined,
    isDefault: raw.isDefault === true ? true : undefined,
    hotkey:
      typeof raw.hotkey === 'string' && raw.hotkey.trim()
        ? raw.hotkey.trim()
        : undefined,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
        ? raw.updatedAt
        : undefined,
  };
}

export function normalizeLabel(
  raw: Partial<LabelDef> & { id: string; name: string }
): LabelDef {
  return {
    id: raw.id,
    name: raw.name,
    color: typeof raw.color === 'string' && raw.color ? raw.color : '#5E6AD2',
    scope: raw.scope === 'project' ? 'project' : 'issue',
    domainId: typeof raw.domainId === 'string' && raw.domainId.trim() ? raw.domainId : null,
    groupId: typeof raw.groupId === 'string' && raw.groupId ? raw.groupId : null,
  };
}

export function normalizeFavorites(raw: unknown): FavoriteItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: FavoriteItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (
      (rec.kind === 'view' || rec.kind === 'customView' || rec.kind === 'project') &&
      typeof rec.id === 'string' &&
      rec.id.trim()
    ) {
      const key = `${rec.kind}:${rec.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ kind: rec.kind, id: rec.id });
      }
    }
  }
  return out;
}

export function normalizeIssueTemplate(
  raw: Partial<IssueTemplate> & { id: string; name: string }
): IssueTemplate {
  return {
    id: raw.id,
    name: raw.name.trim() || 'Untitled template',
    domainId: typeof raw.domainId === 'string' && raw.domainId.trim() ? raw.domainId : null,
    titlePrefix: typeof raw.titlePrefix === 'string' ? raw.titlePrefix : undefined,
    description: typeof raw.description === 'string' ? raw.description : '',
    status: typeof raw.status === 'string' && raw.status ? raw.status : 'todo',
    priority: VALID_PRIORITIES.has(raw.priority as IssuePriority)
      ? (raw.priority as IssuePriority)
      : 'medium',
    projectId: typeof raw.projectId === 'string' && raw.projectId ? raw.projectId : null,
    labels: Array.isArray(raw.labels) ? [...raw.labels] : [],
    estimate: typeof raw.estimate === 'number' ? raw.estimate : null,
    focused: raw.focused === true ? true : undefined,
    subIssues: Array.isArray(raw.subIssues)
      ? raw.subIssues
          .filter((s) => s && typeof s.title === 'string' && s.title.trim())
          .map((s, idx) => ({
            id: typeof s.id === 'string' && s.id ? s.id : `st_${idx}`,
            title: s.title.trim(),
            status: typeof s.status === 'string' ? s.status : undefined,
            priority: VALID_PRIORITIES.has(s.priority as IssuePriority)
              ? (s.priority as IssuePriority)
              : undefined,
            estimate: typeof s.estimate === 'number' ? s.estimate : null,
          }))
      : [],
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export function normalizeProjectTemplate(
  raw: Partial<ProjectTemplate> & { id: string; name: string }
): ProjectTemplate {
  return {
    id: raw.id,
    name: raw.name.trim() || 'Untitled project template',
    domainId: typeof raw.domainId === 'string' && raw.domainId.trim() ? raw.domainId : null,
    color: typeof raw.color === 'string' && raw.color ? raw.color : '#5E6AD2',
    description: typeof raw.description === 'string' ? raw.description : '',
    overview: typeof raw.overview === 'string' ? raw.overview : '',
    status: raw.status ?? 'planned',
    priority: VALID_PRIORITIES.has(raw.priority as IssuePriority)
      ? (raw.priority as IssuePriority)
      : 'medium',
    labels: Array.isArray(raw.labels) ? [...raw.labels] : [],
    milestones: Array.isArray(raw.milestones)
      ? raw.milestones
          .filter((m) => m && typeof m.title === 'string' && m.title.trim())
          .map((m, idx) => ({
            id: typeof m.id === 'string' && m.id ? m.id : `pms_${idx}`,
            title: m.title.trim(),
            description: typeof m.description === 'string' ? m.description : '',
          }))
      : [],
    starterIssues: Array.isArray(raw.starterIssues)
      ? raw.starterIssues
          .filter((s) => s && typeof s.title === 'string' && s.title.trim())
          .map((s, idx) => ({
            id: typeof s.id === 'string' && s.id ? s.id : `psi_${idx}`,
            title: s.title.trim(),
            description: typeof s.description === 'string' ? s.description : '',
            status: typeof s.status === 'string' ? s.status : undefined,
            priority: VALID_PRIORITIES.has(s.priority as IssuePriority)
              ? (s.priority as IssuePriority)
              : undefined,
            milestoneIndex:
              typeof s.milestoneIndex === 'number' ? s.milestoneIndex : null,
            labels: Array.isArray(s.labels) ? [...s.labels] : undefined,
            estimate: typeof s.estimate === 'number' ? s.estimate : null,
          }))
      : [],
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

const VALID_PROJECT_HEALTH = new Set<ProjectHealth>([
  'on_track',
  'at_risk',
  'off_track',
]);

export function normalizeProject(
  p: Partial<Project> & { id: string; name: string }
): Project {
  const updates: ProjectUpdate[] = Array.isArray(p.updates)
    ? p.updates
        .filter((u) => u && typeof u.id === 'string' && typeof u.body === 'string')
        .map((u) => ({
          id: u.id,
          health: VALID_PROJECT_HEALTH.has(u.health) ? u.health : 'on_track',
          body: u.body,
          createdAt: typeof u.createdAt === 'number' ? u.createdAt : Date.now(),
        }))
        .sort((a, b) => b.createdAt - a.createdAt)
    : [];

  const resources: ProjectResource[] = Array.isArray(p.resources)
    ? p.resources
        .filter(
          (r) =>
            r &&
            typeof r.id === 'string' &&
            typeof r.url === 'string' &&
            /^https?:\/\//i.test(r.url)
        )
        .map((r) => ({
          id: r.id,
          title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : r.url,
          url: r.url.trim(),
          createdAt: typeof r.createdAt === 'number' ? r.createdAt : Date.now(),
        }))
    : [];

  const health: ProjectHealth | null =
    p.health && VALID_PROJECT_HEALTH.has(p.health)
      ? p.health
      : updates[0]?.health ?? null;

  return {
    id: p.id,
    name: p.name,
    domainId:
      typeof p.domainId === 'string' && p.domainId.trim()
        ? p.domainId
        : DEFAULT_DOMAIN_ID,
    color: p.color ?? '#5E6AD2',
    icon: typeof p.icon === 'string' && p.icon.trim() ? p.icon.trim() : null,
    description: p.description ?? '',
    overview: typeof p.overview === 'string' ? p.overview : '',
    status: p.status ?? 'planned',
    priority: p.priority ?? 'none',
    startDate: typeof p.startDate === 'number' ? p.startDate : null,
    targetDate: p.targetDate ?? null,
    health,
    labels: Array.isArray(p.labels) ? [...p.labels] : [],
    milestones: Array.isArray(p.milestones)
      ? p.milestones.map((m) => ({
          id: m.id,
          title: m.title,
          description: m.description ?? '',
          targetDate: m.targetDate ?? null,
          completed: Boolean(m.completed),
        }))
      : [],
    updates,
    resources,
    archived: Boolean(p.archived),
    updatedAt: p.updatedAt ?? Date.now(),
  };
}

export function normalizeViewDisplay(
  raw?: Partial<ViewDisplayConfig>,
  fallbackGroup: ViewDisplayConfig['groupBy'] = 'status'
): ViewDisplayConfig {
  const def = createDefaultViewDisplay(fallbackGroup);
  if (!raw) return def;
  const subIssueMode =
    raw.subIssueMode === 'flat' || raw.subIssueMode === 'hidden'
      ? raw.subIssueMode
      : 'nested';
  return {
    layoutMode: raw.layoutMode ?? def.layoutMode,
    groupBy: raw.groupBy ?? def.groupBy,
    sortBy: raw.sortBy ?? def.sortBy,
    sortDirection: raw.sortDirection ?? def.sortDirection,
    showCompleted: raw.showCompleted ?? def.showCompleted,
    showTriage: raw.showTriage ?? def.showTriage ?? true,
    showEmptyGroups: raw.showEmptyGroups ?? def.showEmptyGroups,
    subIssueMode,
    visibleProperties: Array.isArray(raw.visibleProperties)
      ? [...raw.visibleProperties]
      : def.visibleProperties,
  };
}

export function normalizeIssueData(raw: IssueData): IssueData {
  const prev = Array.isArray(raw.previousIdentifiers)
    ? Array.from(
        new Set(
          raw.previousIdentifiers.filter(
            (v): v is string => typeof v === 'string' && v.trim().length > 0
          )
        )
      )
    : undefined;
  return {
    ...raw,
    domainId:
      typeof raw.domainId === 'string' && raw.domainId.trim()
        ? raw.domainId
        : DEFAULT_DOMAIN_ID,
    identifier:
      typeof raw.identifier === 'string' && raw.identifier.trim()
        ? raw.identifier.trim()
        : raw.id,
    ...(prev && prev.length > 0 ? { previousIdentifiers: prev } : {}),
    milestoneId: raw.milestoneId ?? null,
    dueDate: raw.dueDate ?? null,
    estimate: raw.estimate ?? null,
    blockingIds: Array.isArray(raw.blockingIds) ? [...raw.blockingIds] : [],
    blockedByIds: Array.isArray(raw.blockedByIds) ? [...raw.blockedByIds] : [],
    duplicateOfId: raw.duplicateOfId ?? null,
    sortOrder:
      typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)
        ? raw.sortOrder
        : (2000 - raw.number) * 1000,
    labels: Array.isArray(raw.labels) ? [...raw.labels] : [],
    notes: Array.isArray(raw.notes) ? raw.notes.map((n) => ({ ...n })) : [],
  };
}

export function validateWorkspaceSnapshot(raw: unknown): WorkspaceSnapshot {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Backup root must be a JSON object');
  }
  const obj = raw as Record<string, unknown>;

  if (obj.version !== undefined && obj.version !== 1 && obj.version !== 2) {
    throw new Error(`Unsupported backup version: ${String(obj.version)}`);
  }
  if (!Array.isArray(obj.issues)) {
    throw new Error('Backup is missing a valid issues array');
  }

  if (obj.domains !== undefined && !Array.isArray(obj.domains)) {
    throw new Error('Backup domains field must be an array');
  }
  const seenDomainIds = new Set<string>();
  const seenDomainKeys = new Set<string>();
  let defaultDomainCount = 0;
  const domains: DomainDef[] | undefined = Array.isArray(obj.domains)
    ? obj.domains.map((d, idx) => {
        if (!d || typeof d !== 'object' || Array.isArray(d)) {
          throw new Error(`Domain at index ${idx} is malformed`);
        }
        const rec = d as Record<string, unknown>;
        if (typeof rec.id !== 'string' || !rec.id.trim() || typeof rec.name !== 'string') {
          throw new Error(`Domain at index ${idx} requires id and name`);
        }
        if (seenDomainIds.has(rec.id)) {
          throw new Error(`Duplicate domain ID "${rec.id}"`);
        }
        seenDomainIds.add(rec.id);
        const normalized = normalizeDomain(d as DomainDef, idx);
        if (!isValidDomainKey(normalized.key)) {
          throw new Error(`Domain "${normalized.name}" has invalid key "${normalized.key}"`);
        }
        if (seenDomainKeys.has(normalized.key)) {
          throw new Error(`Duplicate domain key "${normalized.key}"`);
        }
        seenDomainKeys.add(normalized.key);
        if (normalized.isDefault) {
          defaultDomainCount++;
          if (defaultDomainCount > 1) {
            throw new Error('Backup domains cannot mark multiple domains as default');
          }
        }
        return normalized;
      })
    : undefined;

  if (obj.workflowStates !== undefined && !Array.isArray(obj.workflowStates)) {
    throw new Error('Backup workflowStates field must be an array');
  }
  const ACTIVE_DEFAULT_CATEGORIES = new Set<StatusCategory>([
    'backlog',
    'unstarted',
    'started',
  ]);
  const seenStateIds = new Set<string>();
  const defaultStateCountByDomain = new Map<string, number>();

  const workflowStates: WorkflowStateDef[] | undefined = Array.isArray(obj.workflowStates)
    ? obj.workflowStates.map((s, idx) => {
        if (!s || typeof s !== 'object' || Array.isArray(s)) {
          throw new Error(`Workflow state at index ${idx} is malformed`);
        }
        const rec = s as Record<string, unknown>;
        if (typeof rec.id !== 'string' || !rec.id.trim() || typeof rec.name !== 'string') {
          throw new Error(`Workflow state at index ${idx} requires id and name`);
        }
        if (/[\r\n\0:]/.test(rec.id)) {
          throw new Error(
            `Workflow state ID "${rec.id.replace(/[\r\n]/g, ' ')}" contains unsafe characters`
          );
        }
        if (seenStateIds.has(rec.id)) {
          throw new Error(`Duplicate workflow state ID "${rec.id}"`);
        }
        seenStateIds.add(rec.id);
        if (!VALID_STATUS_CATEGORIES.has(rec.category as StatusCategory)) {
          throw new Error(
            `Workflow state ${rec.id} has invalid category "${String(rec.category)}"`
          );
        }
        const normalized = normalizeWorkflowState(s as WorkflowStateDef, idx);
        if (normalized.isDefault) {
          if (!ACTIVE_DEFAULT_CATEGORIES.has(normalized.category)) {
            throw new Error(
              `Workflow state ${normalized.id} in category "${normalized.category}" cannot be default`
            );
          }
          const dKey = normalized.domainId ?? DEFAULT_DOMAIN_ID;
          const nextCount = (defaultStateCountByDomain.get(dKey) ?? 0) + 1;
          defaultStateCountByDomain.set(dKey, nextCount);
          if (nextCount > 1) {
            throw new Error('Backup workflowStates cannot mark multiple states as default');
          }
        }
        return normalized;
      })
    : undefined;

  const allowedStatuses =
    workflowStates && workflowStates.length > 0
      ? new Set<string>(workflowStates.map((s) => s.id))
      : new Set<string>(VALID_ISSUE_STATUSES);

  const issues: IssueData[] = obj.issues.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Issue at index ${idx} is malformed`);
    }
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.trim()) {
      throw new Error(`Issue at index ${idx} is missing a valid id`);
    }
    if (typeof r.number !== 'number' || !Number.isFinite(r.number)) {
      throw new Error(`Issue ${r.id} has an invalid number`);
    }
    if (typeof r.title !== 'string') {
      throw new Error(`Issue ${r.id} is missing a title string`);
    }
    if (typeof r.status !== 'string' || !allowedStatuses.has(r.status)) {
      throw new Error(`Issue ${r.id} has invalid status "${String(r.status)}"`);
    }
    if (!VALID_PRIORITIES.has(r.priority as IssuePriority)) {
      throw new Error(`Issue ${r.id} has invalid priority "${String(r.priority)}"`);
    }
    return normalizeIssueData(item as IssueData);
  });

  if (obj.projects !== undefined && !Array.isArray(obj.projects)) {
    throw new Error('Backup projects field must be an array');
  }
  const projects: Project[] = Array.isArray(obj.projects)
    ? obj.projects.map((p, idx) => {
        if (!p || typeof p !== 'object' || Array.isArray(p)) {
          throw new Error(`Project at index ${idx} is malformed`);
        }
        const rec = p as Record<string, unknown>;
        if (typeof rec.id !== 'string' || typeof rec.name !== 'string') {
          throw new Error(`Project at index ${idx} requires id and name`);
        }
        return normalizeProject(p as Project);
      })
    : [];

  if (obj.labels !== undefined && !Array.isArray(obj.labels)) {
    throw new Error('Backup labels field must be an array');
  }
  const labels: LabelDef[] | undefined = Array.isArray(obj.labels)
    ? obj.labels.map((l, idx) => {
        if (!l || typeof l !== 'object' || Array.isArray(l)) {
          throw new Error(`Label at index ${idx} is malformed`);
        }
        const rec = l as Record<string, unknown>;
        if (typeof rec.id !== 'string' || typeof rec.name !== 'string') {
          throw new Error(`Label at index ${idx} requires id and name`);
        }
        return normalizeLabel(l as LabelDef);
      })
    : undefined;

  if (obj.labelGroups !== undefined && !Array.isArray(obj.labelGroups)) {
    throw new Error('Backup labelGroups field must be an array');
  }
  const labelGroups: LabelGroupDef[] = Array.isArray(obj.labelGroups)
    ? obj.labelGroups.map((g, idx) => {
        if (!g || typeof g !== 'object' || Array.isArray(g)) {
          throw new Error(`Label group at index ${idx} is malformed`);
        }
        const rec = g as Record<string, unknown>;
        if (typeof rec.id !== 'string' || typeof rec.name !== 'string') {
          throw new Error(`Label group at index ${idx} requires id and name`);
        }
        return normalizeLabelGroup(g as LabelGroupDef);
      })
    : [];

  const favorites = normalizeFavorites(obj.favorites);

  if (obj.customViews !== undefined && !Array.isArray(obj.customViews)) {
    throw new Error('Backup customViews field must be an array');
  }
  const customViews: CustomView[] = Array.isArray(obj.customViews)
    ? obj.customViews.map((v, idx) => {
        if (!v || typeof v !== 'object' || Array.isArray(v)) {
          throw new Error(`Custom view at index ${idx} is malformed`);
        }
        const rec = v as Record<string, unknown>;
        if (typeof rec.id !== 'string' || typeof rec.name !== 'string') {
          throw new Error(`Custom view at index ${idx} requires id and name`);
        }
        const cv = v as CustomView;
        return {
          ...cv,
          color: typeof cv.color === 'string' && cv.color ? cv.color : '#5E6AD2',
          filters: Array.isArray(cv.filters) ? [...cv.filters] : [],
          display: normalizeViewDisplay(cv.display),
          createdAt: typeof cv.createdAt === 'number' ? cv.createdAt : Date.now(),
        };
      })
    : [];

  let viewConfigs: Record<string, ViewDisplayConfig> = {};
  if (obj.viewConfigs !== undefined) {
    if (!obj.viewConfigs || typeof obj.viewConfigs !== 'object' || Array.isArray(obj.viewConfigs)) {
      throw new Error('Backup viewConfigs field must be an object');
    }
    for (const [key, cfg] of Object.entries(obj.viewConfigs as Record<string, Partial<ViewDisplayConfig>>)) {
      viewConfigs[key] = normalizeViewDisplay(
        cfg,
        key === 'triage' || key === 'backlog' ? 'priority' : 'status'
      );
    }
  }

  const issueTemplates: IssueTemplate[] | undefined = Array.isArray(obj.issueTemplates)
    ? obj.issueTemplates
        .filter((t): t is Partial<IssueTemplate> & { id: string; name: string } =>
          Boolean(t && typeof t === 'object' && typeof (t as IssueTemplate).id === 'string' && typeof (t as IssueTemplate).name === 'string')
        )
        .map(normalizeIssueTemplate)
    : undefined;

  const projectTemplates: ProjectTemplate[] | undefined = Array.isArray(obj.projectTemplates)
    ? obj.projectTemplates
        .filter((t): t is Partial<ProjectTemplate> & { id: string; name: string } =>
          Boolean(t && typeof t === 'object' && typeof (t as ProjectTemplate).id === 'string' && typeof (t as ProjectTemplate).name === 'string')
        )
        .map(normalizeProjectTemplate)
    : undefined;

  const projectStatuses: ProjectStatusDef[] | undefined = Array.isArray(obj.projectStatuses)
    ? resolveProjectStatusList(
        obj.projectStatuses.filter(
          (s): s is Partial<ProjectStatusDef> & { id: string; name: string } =>
            Boolean(
              s &&
                typeof s === 'object' &&
                typeof (s as ProjectStatusDef).id === 'string' &&
                typeof (s as ProjectStatusDef).name === 'string'
            )
        ) as ProjectStatusDef[]
      )
    : undefined;

  return {
    version: 2,
    exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
    ...(domains !== undefined ? { domains } : {}),
    projects,
    ...(workflowStates !== undefined ? { workflowStates } : {}),
    ...(projectStatuses !== undefined ? { projectStatuses } : {}),
    labels,
    labelGroups,
    favorites,
    customViews,
    viewConfigs,
    ...(issueTemplates !== undefined ? { issueTemplates } : {}),
    ...(projectTemplates !== undefined ? { projectTemplates } : {}),
    issues,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      dbPromise = null;
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      dbPromise = null;
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const tx = request.transaction;
      if (!db.objectStoreNames.contains(ISSUES_STORE)) {
        db.createObjectStore(ISSUES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }

      if (tx && event.oldVersion > 0 && event.oldVersion < 2) {
        const metaStore = tx.objectStore(META_STORE);

        const labelsReq = metaStore.get('labels');
        labelsReq.onsuccess = () => {
          const existing = labelsReq.result?.value as LabelDef[] | undefined;
          if (Array.isArray(existing)) {
            const normalized = existing.map(normalizeLabel);
            const hasProjectLabels = normalized.some((l) => l.scope === 'project');
            const migrated = hasProjectLabels
              ? normalized
              : [...normalized, ...DEFAULT_PROJECT_LABELS];
            metaStore.put({ key: 'labels', value: migrated });
          }
        };

        const projectsReq = metaStore.get('projects');
        projectsReq.onsuccess = () => {
          const existing = projectsReq.result?.value as Project[] | undefined;
          if (Array.isArray(existing)) {
            metaStore.put({
              key: 'projects',
              value: existing.map(normalizeProject),
            });
          }
        };

        metaStore.put({ key: 'schemaVersion', value: 2 });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };
  });

  return dbPromise;
}

async function runDbWrite(
  storeNames: string | string[],
  op: (tx: IDBTransaction) => void
): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    try {
      op(tx);
    } catch (err) {
      try {
        tx.abort();
      } catch (abortErr) {
        console.warn('[cadence:db] Failed to abort transaction:', abortErr);
      }
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export async function loadOrSeedWorkspace(): Promise<{
  issues: IssueData[];
  domains: DomainDef[];
  projects: Project[];
  workflowStates: WorkflowStateDef[];
  projectStatuses: ProjectStatusDef[];
  labels: LabelDef[];
  labelGroups: LabelGroupDef[];
  favorites: FavoriteItem[];
  customViews: CustomView[];
  viewConfigs: Record<string, ViewDisplayConfig>;
}> {
  try {
    const db = await openDatabase();
    const [
      existingIssues,
      metaInitialized,
      storedDomains,
      storedProjects,
      storedWorkflowStates,
      storedProjectStatuses,
      storedLabels,
      storedLabelGroups,
      storedFavorites,
      storedCustomViews,
      storedViewConfigs,
    ] = await Promise.all([
      new Promise<IssueData[]>((resolve, reject) => {
        const tx = db.transaction(ISSUES_STORE, 'readonly');
        const req = tx.objectStore(ISSUES_STORE).getAll();
        req.onsuccess = () => resolve(req.result as IssueData[]);
        req.onerror = () => reject(req.error);
      }),
      new Promise<boolean>((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).get('initialized');
        req.onsuccess = () => resolve(Boolean(req.result?.value));
        req.onerror = () => reject(req.error);
      }),
      new Promise<DomainDef[] | null>((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).get('domains');
        req.onsuccess = () => resolve((req.result?.value as DomainDef[]) ?? null);
        req.onerror = () => reject(req.error);
      }),
      new Promise<Project[] | null>((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).get('projects');
        req.onsuccess = () => resolve((req.result?.value as Project[]) ?? null);
        req.onerror = () => reject(req.error);
      }),
      new Promise<WorkflowStateDef[] | null>((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).get('workflowStates');
        req.onsuccess = () => resolve((req.result?.value as WorkflowStateDef[]) ?? null);
        req.onerror = () => reject(req.error);
      }),
      new Promise<ProjectStatusDef[] | null>((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).get('projectStatuses');
        req.onsuccess = () => resolve((req.result?.value as ProjectStatusDef[]) ?? null);
        req.onerror = () => reject(req.error);
      }),
      new Promise<LabelDef[] | null>((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).get('labels');
        req.onsuccess = () => resolve((req.result?.value as LabelDef[]) ?? null);
        req.onerror = () => reject(req.error);
      }),
      new Promise<LabelGroupDef[] | null>((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).get('labelGroups');
        req.onsuccess = () => resolve((req.result?.value as LabelGroupDef[]) ?? null);
        req.onerror = () => reject(req.error);
      }),
      new Promise<FavoriteItem[] | null>((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).get('favorites');
        req.onsuccess = () => resolve((req.result?.value as FavoriteItem[]) ?? null);
        req.onerror = () => reject(req.error);
      }),
      new Promise<CustomView[] | null>((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).get('customViews');
        req.onsuccess = () => resolve((req.result?.value as CustomView[]) ?? null);
        req.onerror = () => reject(req.error);
      }),
      new Promise<Record<string, ViewDisplayConfig> | null>((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).get('viewConfigs');
        req.onsuccess = () =>
          resolve((req.result?.value as Record<string, ViewDisplayConfig>) ?? null);
        req.onerror = () => reject(req.error);
      }),
    ]);

    if (metaInitialized) {
      const normalizedDomains = resolveDomainList(storedDomains, DEFAULT_DOMAINS);
      const normalizedStates =
        Array.isArray(storedWorkflowStates) && storedWorkflowStates.length > 0
          ? storedWorkflowStates.map((s, idx) => normalizeWorkflowState(s, idx))
          : DEFAULT_WORKFLOW_STATES.map((s, idx) => normalizeWorkflowState(s, idx));
      const normalizedProjectStatuses =
        Array.isArray(storedProjectStatuses) && storedProjectStatuses.length > 0
          ? storedProjectStatuses.map((s, idx) => normalizeProjectStatus(s, idx))
          : DEFAULT_PROJECT_STATUSES;
      return {
        issues: existingIssues.map(normalizeIssueData),
        domains: normalizedDomains,
        projects: (storedProjects ?? DEFAULT_PROJECTS).map(normalizeProject),
        workflowStates: normalizedStates,
        projectStatuses: normalizedProjectStatuses,
        labels: (storedLabels ?? ALL_DEFAULT_LABELS).map(normalizeLabel),
        labelGroups: (storedLabelGroups ?? DEFAULT_LABEL_GROUPS).map(normalizeLabelGroup),
        favorites: normalizeFavorites(storedFavorites),
        customViews: Array.isArray(storedCustomViews) ? storedCustomViews : [],
        viewConfigs: storedViewConfigs ?? {},
      };
    }

    const seededIssues = generateSeedIssues(1000).map(normalizeIssueData);
    const seededProjects = DEFAULT_PROJECTS.map(normalizeProject);
    const seededStates = DEFAULT_WORKFLOW_STATES.map((s, idx) =>
      normalizeWorkflowState(s, idx)
    );
    const seededDomains = DEFAULT_DOMAINS.map((d) => ({ ...d }));
    await replaceWorkspaceDatabase(
      seededIssues,
      seededProjects,
      ALL_DEFAULT_LABELS,
      [],
      {},
      DEFAULT_LABEL_GROUPS,
      [],
      seededStates,
      DEFAULT_ISSUE_TEMPLATES,
      DEFAULT_PROJECT_TEMPLATES,
      DEFAULT_PROJECT_STATUSES,
      seededDomains
    );
    return {
      issues: seededIssues,
      domains: seededDomains,
      projects: seededProjects,
      workflowStates: seededStates,
      projectStatuses: DEFAULT_PROJECT_STATUSES,
      labels: ALL_DEFAULT_LABELS,
      labelGroups: DEFAULT_LABEL_GROUPS,
      favorites: [],
      customViews: [],
      viewConfigs: {},
    };
  } catch (err) {
    if (typeof indexedDB !== 'undefined') {
      console.warn('[cadence:db] Failed to load workspace from IndexedDB:', err);
    }
    return {
      issues: generateSeedIssues(1000).map(normalizeIssueData),
      domains: DEFAULT_DOMAINS.map((d) => ({ ...d })),
      projects: DEFAULT_PROJECTS.map(normalizeProject),
      workflowStates: DEFAULT_WORKFLOW_STATES.map((s, idx) =>
        normalizeWorkflowState(s, idx)
      ),
      projectStatuses: DEFAULT_PROJECT_STATUSES,
      labels: ALL_DEFAULT_LABELS,
      labelGroups: DEFAULT_LABEL_GROUPS,
      favorites: [],
      customViews: [],
      viewConfigs: {},
    };
  }
}

export async function persistIssuesBatch(issues: IssueData[]): Promise<void> {
  if (issues.length === 0) return;
  await runDbWrite(ISSUES_STORE, (tx) => {
    const store = tx.objectStore(ISSUES_STORE);
    for (const issue of issues) {
      store.put(issue);
    }
  });
}

export async function deleteIssuesBatch(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await runDbWrite(ISSUES_STORE, (tx) => {
    const store = tx.objectStore(ISSUES_STORE);
    for (const id of ids) {
      store.delete(id);
    }
  });
}

export async function persistDomains(domains: DomainDef[]): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    tx.objectStore(META_STORE).put({ key: 'domains', value: domains });
  });
}

export async function persistProjects(projects: Project[]): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    tx.objectStore(META_STORE).put({ key: 'projects', value: projects });
  });
}

export async function persistLabels(labels: LabelDef[]): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    tx.objectStore(META_STORE).put({ key: 'labels', value: labels });
  });
}

export async function persistLabelGroups(labelGroups: LabelGroupDef[]): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    tx.objectStore(META_STORE).put({ key: 'labelGroups', value: labelGroups });
  });
}

export async function persistFavorites(favorites: FavoriteItem[]): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    tx.objectStore(META_STORE).put({ key: 'favorites', value: favorites });
  });
}

export async function persistCustomViews(customViews: CustomView[]): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    tx.objectStore(META_STORE).put({ key: 'customViews', value: customViews });
  });
}

export async function persistViewConfigs(
  viewConfigs: Record<string, ViewDisplayConfig>
): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    tx.objectStore(META_STORE).put({ key: 'viewConfigs', value: viewConfigs });
  });
}

export async function persistWorkflowStates(
  workflowStates: WorkflowStateDef[]
): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    tx.objectStore(META_STORE).put({ key: 'workflowStates', value: workflowStates });
  });
}

export async function persistProjectStatuses(
  projectStatuses: ProjectStatusDef[]
): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    tx.objectStore(META_STORE).put({ key: 'projectStatuses', value: projectStatuses });
  });
}

export async function persistIssueTemplates(
  issueTemplates: IssueTemplate[]
): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    tx.objectStore(META_STORE).put({ key: 'issueTemplates', value: issueTemplates });
  });
}

export async function persistProjectTemplates(
  projectTemplates: ProjectTemplate[]
): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    tx.objectStore(META_STORE).put({ key: 'projectTemplates', value: projectTemplates });
  });
}

export async function replaceWorkspaceDatabase(
  issues: IssueData[],
  projects: Project[],
  labels: LabelDef[] = ALL_DEFAULT_LABELS,
  customViews: CustomView[] = [],
  viewConfigs: Record<string, ViewDisplayConfig> = {},
  labelGroups: LabelGroupDef[] = DEFAULT_LABEL_GROUPS,
  favorites: FavoriteItem[] = [],
  workflowStates: WorkflowStateDef[] = DEFAULT_WORKFLOW_STATES,
  issueTemplates: IssueTemplate[] = DEFAULT_ISSUE_TEMPLATES,
  projectTemplates: ProjectTemplate[] = DEFAULT_PROJECT_TEMPLATES,
  projectStatuses: ProjectStatusDef[] = DEFAULT_PROJECT_STATUSES,
  domains: DomainDef[] = DEFAULT_DOMAINS
): Promise<void> {
  await runDbWrite([ISSUES_STORE, META_STORE], (tx) => {
    const issuesStore = tx.objectStore(ISSUES_STORE);
    const metaStore = tx.objectStore(META_STORE);

    issuesStore.clear();
    for (const issue of issues) {
      issuesStore.put(issue);
    }

    metaStore.put({ key: 'initialized', value: true });
    metaStore.put({ key: 'schemaVersion', value: 2 });
    metaStore.put({ key: 'domains', value: domains });
    metaStore.put({ key: 'projects', value: projects });
    metaStore.put({ key: 'workflowStates', value: workflowStates });
    metaStore.put({ key: 'projectStatuses', value: projectStatuses });
    metaStore.put({ key: 'labels', value: labels });
    metaStore.put({ key: 'labelGroups', value: labelGroups });
    metaStore.put({ key: 'favorites', value: favorites });
    metaStore.put({ key: 'customViews', value: customViews });
    metaStore.put({ key: 'viewConfigs', value: viewConfigs });
    metaStore.put({ key: 'issueTemplates', value: issueTemplates });
    metaStore.put({ key: 'projectTemplates', value: projectTemplates });
  });
}

export function createSyncChannel(
  onMessage: (msg: SyncMessage) => void
): { post: (msg: SyncMessage) => void; close: () => void } {
  if (typeof BroadcastChannel === 'undefined') {
    return { post: () => {}, close: () => {} };
  }
  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event: MessageEvent<SyncMessage>) => {
    if (event.data && event.data.senderId !== TAB_SENDER_ID) {
      onMessage(event.data);
    }
  };
  return {
    post: (msg: SyncMessage) => channel.postMessage(msg),
    close: () => channel.close(),
  };
}

export async function loadMetaValue<T>(key: string): Promise<T | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openDatabase();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).get(key);
      req.onsuccess = () => resolve((req.result?.value as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn(`[cadence:db] Failed to read meta key "${key}":`, err);
    return null;
  }
}

export async function saveMetaValue<T>(key: string, value: T | null): Promise<void> {
  await runDbWrite(META_STORE, (tx) => {
    const store = tx.objectStore(META_STORE);
    if (value === null) store.delete(key);
    else store.put({ key, value });
  });
}
