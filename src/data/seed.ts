import {
  DomainDef,
  IssueData,
  IssuePriority,
  IssueStatus,
  IssueTemplate,
  LabelDef,
  LabelGroupDef,
  Project,
  ProjectDisplayConfig,
  ProjectHealth,
  ProjectSortByMode,
  ProjectStatusCategory,
  ProjectStatusDef,
  ProjectTemplate,
  ProjectVisibleProperty,
  SortByMode,
  StatusCategory,
  ViewDisplayConfig,
  VisibleProperty,
  WorkflowStateDef,
} from '../types/issue';

export const DEFAULT_DOMAIN_ID = 'dom_general';

export const DEFAULT_DOMAINS: DomainDef[] = [
  {
    id: DEFAULT_DOMAIN_ID,
    name: 'General',
    key: 'ENG',
    color: '#5E6AD2',
    icon: 'layers',
    position: 0,
    isDefault: true,
    nextIssueNumber: 1001,
  },
];

const DAY_MS = 24 * 3600 * 1000;

export const ALL_VISIBLE_PROPERTIES: { id: VisibleProperty; label: string }[] = [
  { id: 'id', label: 'ID' },
  { id: 'priority', label: 'Priority' },
  { id: 'status', label: 'Status' },
  { id: 'project', label: 'Project' },
  { id: 'milestone', label: 'Milestone' },
  { id: 'dueDate', label: 'Due date' },
  { id: 'labels', label: 'Labels' },
  { id: 'estimate', label: 'Estimate' },
  { id: 'subIssues', label: 'Sub-issues' },
  { id: 'updatedAt', label: 'Updated' },
];

export const ALL_PROJECT_VISIBLE_PROPERTIES: {
  id: ProjectVisibleProperty;
  label: string;
}[] = [
  { id: 'milestones', label: 'Milestones' },
  { id: 'summary', label: 'Summary' },
  { id: 'priority', label: 'Priority' },
  { id: 'status', label: 'Status' },
  { id: 'health', label: 'Health' },
  { id: 'targetDate', label: 'Target date' },
  { id: 'issues', label: 'Issues' },
  { id: 'labels', label: 'Labels' },
];

export const PROJECT_SORT_BY_META: Record<ProjectSortByMode, string> = {
  manual: 'Manual',
  status: 'Status',
  priority: 'Priority',
  targetDate: 'Target date',
  name: 'Name',
};

export const SORT_BY_META: Record<SortByMode, string> = {
  manual: 'Manual',
  priority: 'Priority',
  dueDate: 'Due date',
  updatedAt: 'Last updated',
  createdAt: 'Last created',
  title: 'Title',
};

export function createDefaultViewDisplay(
  groupBy: ViewDisplayConfig['groupBy'] = 'status'
): ViewDisplayConfig {
  return {
    layoutMode: 'list',
    groupBy,
    sortBy: 'manual',
    sortDirection: 'asc',
    showCompleted: true,
    showTriage: true,
    showEmptyGroups: false,
    subIssueMode: 'nested',
    visibleProperties: ALL_VISIBLE_PROPERTIES.map((p) => p.id),
  };
}

export function createDefaultProjectDisplay(): ProjectDisplayConfig {
  return {
    layoutMode: 'list',
    groupBy: 'none',
    groupByLabelGroupId: null,
    sortBy: 'manual',
    sortDirection: 'asc',
    showArchived: false,
    showEmptyGroups: false,
    visibleProperties: ALL_PROJECT_VISIBLE_PROPERTIES.map((p) => p.id),
  };
}

export const PROJECT_STATUS_CATEGORY_ORDER: ProjectStatusCategory[] = [
  'backlog',
  'planned',
  'started',
  'paused',
  'completed',
  'canceled',
];

export const PROJECT_STATUS_CATEGORY_META: Record<
  ProjectStatusCategory,
  { label: string; description: string; defaultColor: string; allowAdd: boolean }
> = {
  backlog: {
    label: 'Backlog',
    description: 'Ideas or proposals not yet committed',
    defaultColor: '#71717A',
    allowAdd: true,
  },
  planned: {
    label: 'Planned',
    description: 'Scheduled and scoped projects waiting to start',
    defaultColor: '#A1A1AA',
    allowAdd: true,
  },
  started: {
    label: 'Started',
    description: 'Projects currently in active execution',
    defaultColor: '#F59E0B',
    allowAdd: true,
  },
  paused: {
    label: 'Paused',
    description: 'Temporarily on hold or blocked externally',
    defaultColor: '#71717A',
    allowAdd: true,
  },
  completed: {
    label: 'Completed',
    description: 'Shipped or finished projects',
    defaultColor: '#5E6AD2',
    allowAdd: true,
  },
  canceled: {
    label: 'Canceled',
    description: 'Stopped or archived without completion',
    defaultColor: '#52525B',
    allowAdd: true,
  },
};

export const DEFAULT_PROJECT_STATUSES: ProjectStatusDef[] = [
  {
    id: 'planned',
    name: 'Planned',
    color: '#A1A1AA',
    category: 'planned',
    position: 0,
    isDefault: true,
    hotkey: '1',
  },
  {
    id: 'in_progress',
    name: 'In Progress',
    color: '#F59E0B',
    category: 'started',
    position: 0,
    hotkey: '2',
  },
  {
    id: 'paused',
    name: 'Paused',
    color: '#71717A',
    category: 'paused',
    position: 0,
    hotkey: '3',
  },
  {
    id: 'completed',
    name: 'Completed',
    color: '#5E6AD2',
    category: 'completed',
    position: 0,
    hotkey: '4',
  },
  {
    id: 'canceled',
    name: 'Canceled',
    color: '#52525B',
    category: 'canceled',
    position: 0,
    hotkey: '5',
  },
];

export const PROJECT_STATUS_META: Record<
  'planned' | 'in_progress' | 'paused' | 'completed' | 'canceled',
  { label: string; hotkey: string; order: number; color: string }
> = {
  planned: { label: 'Planned', hotkey: '1', order: 0, color: '#A1A1AA' },
  in_progress: { label: 'In Progress', hotkey: '2', order: 1, color: '#F59E0B' },
  paused: { label: 'Paused', hotkey: '3', order: 2, color: '#71717A' },
  completed: { label: 'Completed', hotkey: '4', order: 3, color: '#5E6AD2' },
  canceled: { label: 'Canceled', hotkey: '5', order: 4, color: '#52525B' },
};

export const PROJECT_HEALTH_META: Record<
  ProjectHealth,
  { label: string; color: string; textClass: string }
> = {
  on_track: { label: 'On track', color: '#22C55E', textClass: 'text-emerald-400' },
  at_risk: { label: 'At risk', color: '#F59E0B', textClass: 'text-amber-400' },
  off_track: { label: 'Off track', color: '#EF4444', textClass: 'text-red-400' },
};

export const ESTIMATE_POINTS = [1, 2, 3, 5, 8] as const;

export const CURATED_COLORS = [
  '#5E6AD2',
  '#22C55E',
  '#F59E0B',
  '#38BDF8',
  '#EC4899',
  '#EF4444',
  '#10B981',
  '#A855F7',
  '#71717A',
];

export function createDefaultProjects(anchorNow = Date.now()): Project[] {
  return [
    {
      id: 'proj_sync',
      name: 'Local Sync Engine',
      color: '#5E6AD2',
      description: 'IndexedDB persistence, delta batching, and cross-tab sync.',
      overview:
        'Keep every issue mutation under a **16ms optimistic budget** while persisting asynchronously to `IndexedDB` and broadcasting deltas across tabs.\n- [x] Dirty-record batching queue (`cadence_solo_v1`)\n- [x] Cross-tab `BroadcastChannel` reconciliation\n- [ ] Encrypted `.cadence-vault.json` conflict stress test',
      status: 'in_progress',
      priority: 'urgent',
      startDate: anchorNow - 10 * DAY_MS,
      targetDate: anchorNow + 18 * DAY_MS,
      health: 'on_track',
      labels: ['plbl_infra'],
      milestones: [
        {
          id: 'ms_sync_1',
          title: 'IndexedDB Delta Queue',
          description: 'Sub-16ms optimistic mutations with dirty-record batching.',
          targetDate: anchorNow + 5 * DAY_MS,
          completed: true,
        },
        {
          id: 'ms_sync_2',
          title: 'Multi-tab Reconciliation',
          description: 'BroadcastChannel sync for issues, projects, and labels.',
          targetDate: anchorNow + 14 * DAY_MS,
          completed: false,
        },
      ],
      updates: [
        {
          id: 'upd_sync_1',
          health: 'on_track',
          body: 'Delta batching and AES-256-GCM vault round-trips verified. Focusing on **Multi-tab Reconciliation** edge cases next.',
          createdAt: anchorNow - 2 * DAY_MS,
        },
      ],
      resources: [
        {
          id: 'res_sync_1',
          title: 'Web Crypto API Reference',
          url: 'https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto',
          createdAt: anchorNow - 6 * DAY_MS,
        },
      ],
      archived: false,
      updatedAt: anchorNow,
    },
    {
      id: 'proj_ui',
      name: 'Workspace UI',
      color: '#22C55E',
      description: 'Virtualized lists, board columns, and crisp typography.',
      overview:
        'Deliver a zero-jitter interface across 1,000+ issues with virtualized list rows, nested sub-issue trees, and clean Linear-inspired elevation.\n- [x] Virtualized row windowing (`38px` / `34px` density)\n- [x] Parent/sub-issue nesting with 2-level cap\n- [ ] Complete Project Overview & Health updates',
      status: 'in_progress',
      priority: 'high',
      startDate: anchorNow - 14 * DAY_MS,
      targetDate: anchorNow + 25 * DAY_MS,
      health: 'at_risk',
      labels: ['plbl_launch'],
      milestones: [
        {
          id: 'ms_ui_1',
          title: 'Zero-Race Keyboard Grid',
          description: 'Deadzone pointer separation and inline R rename.',
          targetDate: anchorNow + 3 * DAY_MS,
          completed: true,
        },
        {
          id: 'ms_ui_2',
          title: 'Tokenized Filter & Display',
          description: 'Custom views, manual sortOrder, and Shift+V display sheet.',
          targetDate: anchorNow + 20 * DAY_MS,
          completed: false,
        },
      ],
      updates: [
        {
          id: 'upd_ui_1',
          health: 'at_risk',
          body: 'Fixed nested sub-issue visibility and overlay surfaces; tracking remaining polish items before milestone freeze.',
          createdAt: anchorNow - 1 * DAY_MS,
        },
      ],
      resources: [],
      archived: false,
      updatedAt: anchorNow,
    },
    {
      id: 'proj_keys',
      name: 'Command & Keys',
      color: '#F59E0B',
      description: 'Declarative Action Registry, chords, and inline pickers.',
      overview:
        'Every workflow action lives in a declarative registry powering `⌘K`, `?` shortcut sheets, and single/chord bindings without mouse reliance.',
      status: 'planned',
      priority: 'medium',
      startDate: anchorNow + 2 * DAY_MS,
      targetDate: anchorNow + 32 * DAY_MS,
      health: null,
      labels: ['plbl_infra'],
      milestones: [
        {
          id: 'ms_keys_1',
          title: 'Canonical Linear Bindings',
          description: 'Full Shift+Property and G+Navigation chord parity.',
          targetDate: anchorNow + 12 * DAY_MS,
          completed: false,
        },
      ],
      updates: [],
      resources: [],
      archived: false,
      updatedAt: anchorNow,
    },
    {
      id: 'proj_ops',
      name: 'Solo Ops & Backup',
      color: '#38BDF8',
      description: 'JSON workspace portability, templates, and personal workflow.',
      overview:
        'Ensure zero lock-in with strict v2 JSON export/import validation and human-readable Markdown folder sync (`issues/*.md`).',
      status: 'planned',
      priority: 'low',
      startDate: anchorNow + 7 * DAY_MS,
      targetDate: anchorNow + 45 * DAY_MS,
      health: null,
      labels: ['plbl_maint'],
      milestones: [
        {
          id: 'ms_ops_1',
          title: 'v2 Portable JSON Snapshots',
          description: 'Round-trip export/import for issues, milestones, and labels.',
          targetDate: anchorNow + 28 * DAY_MS,
          completed: false,
        },
      ],
      updates: [],
      resources: [],
      archived: false,
      updatedAt: anchorNow,
    },
  ];
}

export const DEFAULT_PROJECTS: Project[] = createDefaultProjects();

export const DEFAULT_LABELS: LabelDef[] = [
  { id: 'lbl_bug', name: 'Bug', color: '#EF4444', scope: 'issue' },
  { id: 'lbl_feature', name: 'Feature', color: '#5E6AD2', scope: 'issue' },
  { id: 'lbl_perf', name: 'Performance', color: '#F59E0B', scope: 'issue' },
  { id: 'lbl_design', name: 'Design', color: '#EC4899', scope: 'issue' },
  { id: 'lbl_refactor', name: 'Refactor', color: '#10B981', scope: 'issue' },
  { id: 'lbl_docs', name: 'Docs', color: '#71717A', scope: 'issue' },
];

export const DEFAULT_PROJECT_LABELS: LabelDef[] = [
  { id: 'plbl_infra', name: 'Core Infra', color: '#5E6AD2', scope: 'project' },
  { id: 'plbl_launch', name: 'Launch', color: '#22C55E', scope: 'project' },
  { id: 'plbl_exp', name: 'Experiment', color: '#A855F7', scope: 'project' },
  { id: 'plbl_maint', name: 'Maintenance', color: '#F59E0B', scope: 'project' },
];

export const DEFAULT_LABEL_GROUPS: LabelGroupDef[] = [];

export const ALL_DEFAULT_LABELS: LabelDef[] = [
  ...DEFAULT_LABELS,
  ...DEFAULT_PROJECT_LABELS,
];

export const STATUS_CATEGORY_ORDER: StatusCategory[] = [
  'triage',
  'backlog',
  'unstarted',
  'started',
  'completed',
  'canceled',
];

export const STATUS_DISPLAY_CATEGORY_ORDER: StatusCategory[] = [
  'triage',
  'started',
  'unstarted',
  'backlog',
  'completed',
  'canceled',
];

export const STATUS_BOARD_CATEGORY_ORDER: StatusCategory[] = [
  'triage',
  'backlog',
  'unstarted',
  'started',
  'completed',
  'canceled',
];

export const STATUS_CATEGORY_META: Record<
  StatusCategory,
  { label: string; description: string; defaultColor: string; allowAdd: boolean }
> = {
  triage: {
    label: 'Triage',
    description: 'Incoming requests awaiting review',
    defaultColor: '#F59E0B',
    allowAdd: false,
  },
  backlog: {
    label: 'Backlog',
    description: 'Deferred or future candidates',
    defaultColor: '#71717A',
    allowAdd: true,
  },
  unstarted: {
    label: 'Unstarted',
    description: 'Ready to be picked up',
    defaultColor: '#A1A1AA',
    allowAdd: true,
  },
  started: {
    label: 'Started',
    description: 'Actively in progress or in pipeline stages',
    defaultColor: '#EAB308',
    allowAdd: true,
  },
  completed: {
    label: 'Completed',
    description: 'Finished or won outcomes',
    defaultColor: '#5E6AD2',
    allowAdd: true,
  },
  canceled: {
    label: 'Canceled',
    description: 'Stopped, declined, or closed without completion',
    defaultColor: '#71717A',
    allowAdd: true,
  },
};

export const DEFAULT_WORKFLOW_STATES: WorkflowStateDef[] = [
  {
    id: 'triage',
    name: 'Triage',
    color: '#F59E0B',
    category: 'triage',
    position: 0,
    description: 'Issue needs to be triaged',
    hotkey: '1',
  },
  {
    id: 'backlog',
    name: 'Backlog',
    color: '#71717A',
    category: 'backlog',
    position: 0,
    hotkey: '4',
  },
  {
    id: 'todo',
    name: 'Todo',
    color: '#A1A1AA',
    category: 'unstarted',
    position: 0,
    isDefault: true,
    hotkey: '3',
  },
  {
    id: 'in_progress',
    name: 'In Progress',
    color: '#EAB308',
    category: 'started',
    position: 0,
    hotkey: '2',
  },
  {
    id: 'done',
    name: 'Done',
    color: '#5E6AD2',
    category: 'completed',
    position: 0,
    hotkey: '5',
  },
  {
    id: 'canceled',
    name: 'Canceled',
    color: '#71717A',
    category: 'canceled',
    position: 0,
    hotkey: '6',
  },
];

export const STATUS_META: Record<
  'triage' | 'in_progress' | 'todo' | 'backlog' | 'done' | 'canceled',
  { label: string; hotkey: string; order: number }
> = {
  triage: { label: 'Triage', hotkey: '1', order: 0 },
  in_progress: { label: 'In Progress', hotkey: '2', order: 1 },
  todo: { label: 'Todo', hotkey: '3', order: 2 },
  backlog: { label: 'Backlog', hotkey: '4', order: 3 },
  done: { label: 'Done', hotkey: '5', order: 4 },
  canceled: { label: 'Canceled', hotkey: '6', order: 5 },
};

export const PRIORITY_META: Record<
  IssuePriority,
  { label: string; hotkey: string; weight: number }
> = {
  urgent: { label: 'Urgent', hotkey: '1', weight: 4 },
  high: { label: 'High', hotkey: '2', weight: 3 },
  medium: { label: 'Medium', hotkey: '3', weight: 2 },
  low: { label: 'Low', hotkey: '4', weight: 1 },
  none: { label: 'No priority', hotkey: '0', weight: 0 },
};

const VERBS = [
  'Eliminate frame drops during',
  'Prevent race condition in',
  'Optimize delta batching for',
  'Add deterministic ordering to',
  'Fix stale cursor state after',
  'Reduce memory footprint of',
  'Support bulk mutation rollback in',
  'Enforce strict schema validation on',
  'Debounce background flush for',
  'Preserve scroll anchor across',
  'Refine keyboard focus ring in',
  'Streamline keyboard navigation for',
  'Guard against duplicate writes during',
  'Improve contrast and alignment of',
  'Accelerate cold-start index load for',
];

const SUBJECTS = [
  'virtualized issue lists with 1,000+ rows',
  'multi-tab BroadcastChannel delta reconciliation',
  'chorded keybinding timeout transitions',
  'optimistic status updates across Kanban columns',
  'IndexedDB transaction queue under rapid triage',
  'Command Palette contextual target resolution',
  'inline priority and label picker navigation',
  'bulk multi-select undo snapshots',
  'JSON export and restore validation',
  'sub-16ms full-text filter matching',
  'editable field focus guard for single-key verbs',
  'collapsed group offset calculation',
  'sub-issue progress rollup on parent rows',
  'tabular numeric alignment in high-density rows',
  'keyboard cursor preservation on detail exit',
];

const DETAIL_TEMPLATES = [
  'Observed during high-throughput keyboard triage sessions. Local memory updates immediately via MobX observable transactions, while background persistence batches dirty records into IndexedDB.',
  'Reproducible when switching rapidly between Triage, Focus, and Board layouts. Ensure derived MobX computed lists update without forcing a full layout recalculation.',
  'Affects solo workflow when navigating solely via J/K and applying bulk changes with X + S/P/L. Keep the Action Registry as the single source of truth for both menu labels and key triggers.',
  'Verify cold reload from IndexedDB restores exact parent/child sub-issue links, focus stars, and timestamped notes with zero server dependency.',
];

function createRng(seed: number) {
  let a = seed;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSeedIssues(count = 1000): IssueData[] {
  const rng = createRng(20261214);
  const now = Date.now();
  const baseProjects = DEFAULT_PROJECTS;
  const issues: IssueData[] = [];

  for (let i = 0; i < count; i++) {
    const num = count - i; // ENG-1000 down to ENG-1
    let status: IssueStatus;

    if (i < 16) {
      status = 'triage';
    } else if (i < 95) {
      status = 'in_progress';
    } else if (i < 285) {
      status = 'todo';
    } else if (i < 775) {
      status = 'backlog';
    } else if (i < 970) {
      status = 'done';
    } else {
      status = 'canceled';
    }

    const priorityRoll = rng();
    let priority: IssuePriority = 'none';
    if (priorityRoll < 0.08) priority = 'urgent';
    else if (priorityRoll < 0.26) priority = 'high';
    else if (priorityRoll < 0.58) priority = 'medium';
    else if (priorityRoll < 0.84) priority = 'low';

    const projectRoll = rng();
    const project =
      projectRoll < 0.12
        ? null
        : baseProjects[Math.floor(rng() * baseProjects.length)];
    const projectId = project?.id ?? null;

    let milestoneId: string | null = null;
    if (project && project.milestones.length > 0 && rng() < 0.42) {
      milestoneId =
        project.milestones[Math.floor(rng() * project.milestones.length)].id;
    }

    const labels: string[] = [];
    if (rng() < 0.65) {
      labels.push(DEFAULT_LABELS[Math.floor(rng() * DEFAULT_LABELS.length)].id);
    }
    if (rng() < 0.18) {
      const second = DEFAULT_LABELS[Math.floor(rng() * DEFAULT_LABELS.length)].id;
      if (!labels.includes(second)) labels.push(second);
    }

    const verb = VERBS[Math.floor(rng() * VERBS.length)];
    const subject = SUBJECTS[Math.floor(rng() * SUBJECTS.length)];
    const detail = DETAIL_TEMPLATES[Math.floor(rng() * DETAIL_TEMPLATES.length)];

    const ageHours = Math.floor(rng() * 24 * 45) + i * 0.2;
    const createdAt = Math.floor(now - ageHours * 3600 * 1000);
    const updatedAt = Math.floor(
      createdAt + rng() * Math.min(ageHours * 3600 * 1000, 72 * 3600 * 1000)
    );

    const focused =
      (status === 'in_progress' && i >= 16 && i < 23) ||
      (status === 'todo' && i >= 95 && i < 98);

    // Seed realistic deadlines & estimates on top active/triage items (including Today & Overdue)
    let dueDate: number | null = null;
    if (status !== 'done' && status !== 'canceled' && rng() < 0.14) {
      const dayOffset = Math.floor(rng() * 14) - 2;
      const d = new Date(now + dayOffset * DAY_MS);
      d.setHours(23, 59, 59, 0);
      dueDate = d.getTime();
    }

    let estimate: number | null = null;
    if (rng() < 0.35) {
      estimate = ESTIMATE_POINTS[Math.floor(rng() * ESTIMATE_POINTS.length)];
    }

    issues.push({
      id: `ENG-${num}`,
      number: num,
      title: `${verb} ${subject}`,
      description: `${detail}\n\nTarget latency budget: <16ms local mutation, zero server dependency, portable JSON backup.`,
      status,
      priority,
      projectId,
      milestoneId,
      labels,
      parentId: null,
      dueDate,
      estimate,
      blockingIds: [],
      blockedByIds: [],
      duplicateOfId: null,
      sortOrder: (count + 1 - num) * 1000,
      focused,
      notes:
        i < 24
          ? [
              {
                id: `note_${num}_1`,
                body: 'Verified deterministic ordering and instant MobX row updates.',
                createdAt: updatedAt,
                kind: 'note',
              },
            ]
          : [],
      createdAt,
      updatedAt,
    });
  }

  // Link realistic sub-issues & relations onto top active issues
  const parentCandidates = issues.filter((it) => it.status === 'in_progress').slice(0, 6);
  const childPool = issues.filter((it) => it.status === 'todo' || it.status === 'done');
  if (parentCandidates.length >= 4 && childPool.length >= 6) {
    parentCandidates[2].parentId = parentCandidates[0].id;
    parentCandidates[3].parentId = parentCandidates[0].id;
    childPool[0].parentId = parentCandidates[0].id;
    childPool[0].status = 'done';

    childPool[3].parentId = parentCandidates[1].id;
    childPool[4].parentId = parentCandidates[1].id;

    // Seed a symmetric blocking relation on top active issues
    parentCandidates[0].blockedByIds = [childPool[5].id];
    childPool[5].blockingIds = [parentCandidates[0].id];
  }

  return issues;
}

export const DEFAULT_ISSUE_TEMPLATES: IssueTemplate[] = [
  {
    id: 'itpl_bug_report',
    name: 'Bug report',
    titlePrefix: '[Bug] ',
    description:
      '## Steps to reproduce\n1. \n2. \n\n## Expected behavior\n\n## Actual behavior\n',
    status: 'todo',
    priority: 'high',
    projectId: null,
    labels: ['lbl_bug'],
    estimate: 2,
    subIssues: [
      { id: 'st_bug_repro', title: 'Reproduce issue locally', priority: 'high' },
      { id: 'st_bug_fix', title: 'Implement fix & regression test', priority: 'high' },
    ],
    updatedAt: 1_700_000_000_000,
  },
  {
    id: 'itpl_feature_spec',
    name: 'Feature spec',
    description:
      '## Goal\n\n## Scope\n- [ ] \n\n## Acceptance criteria\n- [ ] \n',
    status: 'backlog',
    priority: 'medium',
    projectId: null,
    labels: ['lbl_feature'],
    estimate: 3,
    subIssues: [],
    updatedAt: 1_700_000_000_000,
  },
];

export const DEFAULT_PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'ptpl_product_launch',
    name: 'Product launch',
    color: '#5E6AD2',
    description: 'End-to-end checklist for shipping a new milestone.',
    overview:
      '## Goals\n- Ship reliably with zero critical regressions.\n\n## Success criteria\n- [ ] Core flow verified\n- [ ] Docs updated',
    status: 'planned',
    priority: 'high',
    labels: [],
    milestones: [
      { id: 'pms_1', title: 'Build & Verify', description: 'Complete core implementation and QA.' },
      { id: 'pms_2', title: 'Launch', description: 'Roll out and monitor feedback.' },
    ],
    starterIssues: [
      {
        id: 'psi_1',
        title: 'Define launch scope and acceptance criteria',
        status: 'todo',
        priority: 'high',
        milestoneIndex: 0,
      },
      {
        id: 'psi_2',
        title: 'Verify edge cases and empty states',
        status: 'todo',
        priority: 'medium',
        milestoneIndex: 0,
      },
      {
        id: 'psi_3',
        title: 'Publish release notes',
        status: 'backlog',
        priority: 'low',
        milestoneIndex: 1,
      },
    ],
    updatedAt: 1_700_000_000_000,
  },
];
