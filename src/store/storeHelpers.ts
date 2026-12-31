import {
  DEFAULT_PROJECT_STATUSES,
  PROJECT_STATUS_CATEGORY_ORDER,
} from '../data/seed';
import {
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
