import {
  DEFAULT_PROJECT_STATUSES,
  PROJECT_STATUS_CATEGORY_ORDER,
} from '../data/seed';
import {
  DomainDef,
  LabelDef,
  LabelGroupDef,
  ProjectStatusCategory,
  ProjectStatusDef,
  StatusCategory,
  WorkflowStateDef,
} from '../types/issue';

export const VALID_PROJECT_STATUS_CATEGORIES = new Set<ProjectStatusCategory>([
  'backlog',
  'planned',
  'started',
  'paused',
  'completed',
  'canceled',
]);

export function isProjectTerminalCategory(category: ProjectStatusCategory): boolean {
  return category === 'completed' || category === 'canceled';
}

export function sortWorkflowStatesByCategory(
  states: WorkflowStateDef[],
  categoryOrder: StatusCategory[]
): WorkflowStateDef[] {
  const rank = new Map<StatusCategory, number>();
  categoryOrder.forEach((c, i) => rank.set(c, i));
  return [...states].sort((a, b) => {
    const ca = rank.get(a.category) ?? 99;
    const cb = rank.get(b.category) ?? 99;
    if (ca !== cb) return ca - cb;
    if (a.position !== b.position) return a.position - b.position;
    return a.name.localeCompare(b.name);
  });
}

export function sortProjectStatusesByCategory(
  states: ProjectStatusDef[],
  categoryOrder: ProjectStatusCategory[] = PROJECT_STATUS_CATEGORY_ORDER
): ProjectStatusDef[] {
  const rank = new Map<ProjectStatusCategory, number>();
  categoryOrder.forEach((c, i) => rank.set(c, i));
  return [...states].sort((a, b) => {
    const ca = rank.get(a.category) ?? 99;
    const cb = rank.get(b.category) ?? 99;
    if (ca !== cb) return ca - cb;
    if (a.position !== b.position) return a.position - b.position;
    return a.name.localeCompare(b.name);
  });
}

export function normalizeProjectStatus(
  raw: Partial<ProjectStatusDef> & { id: string; name: string },
  fallbackIndex = 0
): ProjectStatusDef {
  const category: ProjectStatusCategory = VALID_PROJECT_STATUS_CATEGORIES.has(
    raw.category as ProjectStatusCategory
  )
    ? (raw.category as ProjectStatusCategory)
    : 'planned';
  return {
    id: raw.id,
    name: raw.name.trim() || raw.id,
    color: typeof raw.color === 'string' && raw.color ? raw.color : '#A1A1AA',
    category,
    position:
      typeof raw.position === 'number' && Number.isFinite(raw.position)
        ? raw.position
        : fallbackIndex,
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

export function resolveProjectStatusList(
  raw?: ProjectStatusDef[] | null
): ProjectStatusDef[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_PROJECT_STATUSES.map((s) => ({ ...s }));
  }
  const seen = new Set<string>();
  const normalized: ProjectStatusDef[] = [];
  raw.forEach((s, idx) => {
    if (!s || typeof s.id !== 'string' || typeof s.name !== 'string') return;
    if (seen.has(s.id)) return;
    seen.add(s.id);
    normalized.push(normalizeProjectStatus(s, idx));
  });
  return normalized.length > 0
    ? normalized
    : DEFAULT_PROJECT_STATUSES.map((s) => ({ ...s }));
}

export function sortLabelsByGroup(
  labels: LabelDef[],
  groupsById: Map<string, LabelGroupDef>
): LabelDef[] {
  return [...labels].sort((a, b) => {
    const ga = a.groupId ? groupsById.get(a.groupId)?.name ?? '' : '';
    const gb = b.groupId ? groupsById.get(b.groupId)?.name ?? '' : '';
    if (ga === gb) return 0;
    if (!ga) return 1;
    if (!gb) return -1;
    return ga.localeCompare(gb);
  });
}

export function toSlugId(prefix: string, name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  return `${prefix}_${base || 'item'}_${Math.random().toString(36).slice(2, 6)}`;
}

export const DOMAIN_KEY_REGEX = /^[A-Z0-9]{2,5}$/;

export function normalizeDomainKey(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
}

export function isValidDomainKey(key: string): boolean {
  return DOMAIN_KEY_REGEX.test(key);
}

export function normalizeDomain(
  raw: Partial<DomainDef> & { id: string; name: string },
  fallbackIndex = 0
): DomainDef {
  const normalizedKey = normalizeDomainKey(raw.key || raw.name || 'DOM');
  const safeKey =
    normalizedKey.length >= 2
      ? normalizedKey
      : (normalizedKey + 'XX').slice(0, 2);
  return {
    id: raw.id,
    name: raw.name.trim() || safeKey,
    key: safeKey,
    color: typeof raw.color === 'string' && raw.color ? raw.color : '#5E6AD2',
    icon: typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim() : null,
    position:
      typeof raw.position === 'number' && Number.isFinite(raw.position)
        ? raw.position
        : fallbackIndex,
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : undefined,
    isDefault: raw.isDefault === true ? true : undefined,
    nextIssueNumber:
      typeof raw.nextIssueNumber === 'number' &&
      Number.isFinite(raw.nextIssueNumber) &&
      raw.nextIssueNumber >= 1
        ? Math.floor(raw.nextIssueNumber)
        : 1,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
        ? raw.updatedAt
        : undefined,
  };
}

export function resolveDomainList(
  raw: DomainDef[] | null | undefined,
  fallbackDefault: DomainDef[]
): DomainDef[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return fallbackDefault.map((d) => ({ ...d }));
  }
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const out: DomainDef[] = [];
  raw.forEach((d, idx) => {
    if (!d || typeof d.id !== 'string' || typeof d.name !== 'string') return;
    if (seenIds.has(d.id)) return;
    const norm = normalizeDomain(d, idx);
    let key = norm.key;
    let attempt = 1;
    while (seenKeys.has(key)) {
      const suffix = String(attempt++);
      key = `${norm.key.slice(0, 5 - suffix.length)}${suffix}`;
    }
    seenIds.add(norm.id);
    seenKeys.add(key);
    out.push({ ...norm, key });
  });
  if (out.length === 0) return fallbackDefault.map((d) => ({ ...d }));
  if (!out.some((d) => d.isDefault)) {
    out[0] = { ...out[0], isDefault: true };
  }
  return out;
}

export function pickStateForCategory(
  states: WorkflowStateDef[],
  category: StatusCategory,
  preferredStateId?: string
): WorkflowStateDef | undefined {
  if (preferredStateId) {
    const exact = states.find((s) => s.id === preferredStateId);
    if (exact) return exact;
  }
  const matching = states
    .filter((s) => s.category === category)
    .sort((a, b) => a.position - b.position);
  return matching.find((s) => s.isDefault) ?? matching[0] ?? states.find((s) => s.isDefault) ?? states[0];
}

export function createWorkflowStatesForDomain(
  domainId: string,
  baseStates: WorkflowStateDef[],
  useBareIds = false
): WorkflowStateDef[] {
  return baseStates.map((s) => ({
    ...s,
    id: useBareIds ? s.id : `${domainId}_${s.id}`,
    domainId,
  }));
}

export function isLabelVisibleInDomain(
  label: Pick<LabelDef, 'domainId'>,
  domainId: string | null | undefined
): boolean {
  if (!label.domainId) return true; // Workspace-shared
  if (!domainId) return true; // Cross-domain view
  return label.domainId === domainId;
}

export function sanitizeLabelIdsForDomain(
  labelIds: string[],
  labelsById: Map<string, LabelDef>,
  targetDomainId: string
): string[] {
  return labelIds.filter((id) => {
    const lbl = labelsById.get(id);
    if (!lbl) return false;
    return !lbl.domainId || lbl.domainId === targetDomainId;
  });
}

export function renameIdentifierPrefix(
  identifier: string,
  oldKey: string,
  newKey: string
): string {
  const prefix = `${oldKey}-`;
  if (identifier.startsWith(prefix)) {
    return `${newKey}-${identifier.slice(prefix.length)}`;
  }
  return identifier;
}

