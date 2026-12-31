import { runInAction } from 'mobx';
import {
  ALL_DEFAULT_LABELS,
  createDefaultViewDisplay,
  DEFAULT_LABEL_GROUPS,
  DEFAULT_PROJECTS,
  DEFAULT_WORKFLOW_STATES,
} from '../data/seed';
import { SyncDirectoryHandle, SyncFileHandle } from '../store/syncEngine';
import { workspaceStore } from '../store/workspaceStore';
import {
  CustomView,
  FavoriteItem,
  IssueData,
  IssuePriority,
  IssueStatus,
  LabelDef,
  LabelGroupDef,
  Project,
  StatusMoveOrdering,
  ViewDisplayConfig,
  ViewId,
  WorkflowStateDef,
} from '../types/issue';

export function makeIssue(overrides: Partial<IssueData> & { id?: string; number?: number } = {}): IssueData {
  const num = overrides.number ?? 1;
  const id = overrides.id ?? `ENG-${num}`;
  const now = overrides.updatedAt ?? 1_700_000_000_000 + num * 1000;
  return {
    id,
    number: num,
    title: `Issue ${id}`,
    description: '',
    status: 'todo',
    priority: 'medium',
    projectId: DEFAULT_PROJECTS[0].id,
    milestoneId: null,
    labels: [],
    parentId: null,
    dueDate: null,
    estimate: null,
    blockingIds: [],
    blockedByIds: [],
    duplicateOfId: null,
    sortOrder: num * 1000,
    focused: false,
    notes: [],
    createdAt: overrides.createdAt ?? now,
    updatedAt: now,
    ...overrides,
  };
}

export function resetWorkspaceStore(options?: {
  issues?: IssueData[];
  projects?: Project[];
  workflowStates?: WorkflowStateDef[];
  labels?: LabelDef[];
  labelGroups?: LabelGroupDef[];
  favorites?: FavoriteItem[];
  customViews?: CustomView[];
  viewConfigs?: Record<string, ViewDisplayConfig>;
  activeView?: ViewId;
  activeProjectId?: string | null;
  activeCustomViewId?: string | null;
  statusMoveOrdering?: StatusMoveOrdering;
}) {
  const issues = options?.issues ?? [];
  const projects = options?.projects ?? [...DEFAULT_PROJECTS];
  const workflowStates =
    options?.workflowStates ?? DEFAULT_WORKFLOW_STATES.map((s) => ({ ...s }));
  const labels = options?.labels ?? [...ALL_DEFAULT_LABELS];
  const labelGroups = options?.labelGroups ?? [...DEFAULT_LABEL_GROUPS];
  const favorites = options?.favorites ?? [];
  const customViews = options?.customViews ?? [];
  const viewConfigs = options?.viewConfigs ?? {};

  if (typeof window !== 'undefined') {
    window.localStorage.clear();
    window.location.hash = '';
  }

  runInAction(() => {
    const internal = workspaceStore as unknown as {
      hydrate: (
        i: IssueData[],
        p: Project[],
        l: LabelDef[],
        cv: CustomView[],
        vc: Record<string, ViewDisplayConfig>,
        lg: LabelGroupDef[],
        fav: FavoriteItem[],
        ws: WorkflowStateDef[]
      ) => void;
      dirtyQueue: Map<string, IssueData>;
      flushScheduled: boolean;
      initialized: boolean;
      prevVisibleOrder: string[];
      vaultPassphraseValue: string | null;
    };

    internal.dirtyQueue.clear();
    internal.flushScheduled = false;
    internal.initialized = true;
    internal.prevVisibleOrder = [];
    internal.vaultPassphraseValue = null;

    workspaceStore.undoStack = [];
    workspaceStore.selectedIds.clear();
    workspaceStore.collapsedGroups.clear();
    workspaceStore.expandedParentIds.clear();
    workspaceStore.adHocFilters = [];
    workspaceStore.searchQuery = '';
    workspaceStore.editingIssueId = null;
    workspaceStore.editingTitleDraft = '';
    workspaceStore.openIssueId = null;
    workspaceStore.activeIssueId = null;
    workspaceStore.selectionAnchorId = null;
    workspaceStore.projectTab = 'overview';
    workspaceStore.projectDetailsOpen = true;
    workspaceStore.projectIssuesDetailsOpen = false;
    workspaceStore.activeMilestoneFilterId = null;
    workspaceStore.contextMenu = null;
    workspaceStore.pickerMode = null;
    workspaceStore.inlineTargetId = null;
    workspaceStore.projectTargetId = null;
    workspaceStore.quickCreateDefaultStatus = null;
    workspaceStore.quickCreateDefaults = null;
    workspaceStore.isCommandPaletteOpen = false;
    workspaceStore.isQuickCreateOpen = false;
    workspaceStore.isShortcutHelpOpen = false;
    workspaceStore.isLabelManagerOpen = false;
    workspaceStore.isStatusManagerOpen = false;
    workspaceStore.isCreateProjectOpen = false;
    workspaceStore.isFilterOpen = false;
    workspaceStore.isDisplayOptionsOpen = false;
    workspaceStore.isSaveViewOpen = false;
    workspaceStore.isSyncModalOpen = false;
    workspaceStore.toast = null;
    workspaceStore.savedFolderHandle = null;
    workspaceStore.connectedFolderName = null;
    workspaceStore.folderAutoSync = false;
    workspaceStore.syncStatus = 'idle';
    workspaceStore.lastSyncedAt = null;
    workspaceStore.lastSyncError = null;
    workspaceStore.vaultRevision = 1;
    workspaceStore.hasVaultPassphrase = false;
    workspaceStore.sidebarCollapsed = false;
    workspaceStore.rowDensity = 'comfortable';
    workspaceStore.hideCompletedSubIssues = false;
    workspaceStore.subIssueOrder = 'manual';
    workspaceStore.statusMoveOrdering = options?.statusMoveOrdering ?? 'none';

    internal.hydrate(
      issues,
      projects,
      labels,
      customViews,
      viewConfigs,
      labelGroups,
      favorites,
      workflowStates
    );

    const view = options?.activeView ?? 'all';
    workspaceStore.setView(
      view,
      view === 'project'
        ? options?.activeProjectId ?? projects[0]?.id ?? null
        : view === 'custom'
          ? options?.activeCustomViewId ?? customViews[0]?.id ?? null
          : null
    );
  });
}

export function makeDisplayConfig(
  overrides: Partial<ViewDisplayConfig> = {}
): ViewDisplayConfig {
  return {
    ...createDefaultViewDisplay('none'),
    ...overrides,
  };
}

export function seedQuickIssue(
  id: string,
  number: number,
  status: IssueStatus = 'todo',
  priority: IssuePriority = 'medium',
  extra: Partial<IssueData> = {}
): IssueData {
  return makeIssue({ id, number, status, priority, ...extra });
}

class InMemoryFileHandle implements SyncFileHandle {
  kind: 'file' = 'file';
  name: string;
  content: string;
  lastModified: number;

  constructor(name: string, content = '', lastModified = Date.now()) {
    this.name = name;
    this.content = content;
    this.lastModified = lastModified;
  }

  async getFile(): Promise<File> {
    return new File([this.content], this.name, {
      type: 'text/plain',
      lastModified: this.lastModified,
    });
  }

  async createWritable() {
    let buffer = '';
    return {
      write: async (data: string | Blob | BufferSource) => {
        if (typeof data === 'string') {
          buffer += data;
        } else if (data instanceof Blob) {
          buffer += await data.text();
        } else {
          buffer += new TextDecoder().decode(data);
        }
      },
      close: async () => {
        this.content = buffer;
        this.lastModified = Date.now();
      },
    };
  }
}

export class InMemorySyncDirectoryHandle implements SyncDirectoryHandle {
  kind: 'directory' = 'directory';
  name: string;
  private entries = new Map<string, InMemorySyncDirectoryHandle | InMemoryFileHandle>();

  constructor(name = 'cadence-sync-folder') {
    this.name = name;
  }

  async getFileHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<SyncFileHandle> {
    const existing = this.entries.get(name);
    if (existing) {
      if (existing.kind !== 'file') {
        throw new Error(`Entry ${name} is a directory`);
      }
      return existing;
    }
    if (!options?.create) {
      throw new DOMException(`File ${name} not found`, 'NotFoundError');
    }
    const created = new InMemoryFileHandle(name);
    this.entries.set(name, created);
    return created;
  }

  async getDirectoryHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<SyncDirectoryHandle> {
    const existing = this.entries.get(name);
    if (existing) {
      if (existing.kind !== 'directory') {
        throw new Error(`Entry ${name} is a file`);
      }
      return existing;
    }
    if (!options?.create) {
      throw new DOMException(`Directory ${name} not found`, 'NotFoundError');
    }
    const created = new InMemorySyncDirectoryHandle(name);
    this.entries.set(name, created);
    return created;
  }

  async removeEntry(name: string): Promise<void> {
    this.entries.delete(name);
  }

  async *values(): AsyncIterable<SyncDirectoryHandle | SyncFileHandle> {
    for (const entry of this.entries.values()) {
      yield entry;
    }
  }

  async queryPermission(): Promise<'granted'> {
    return 'granted';
  }

  async requestPermission(): Promise<'granted'> {
    return 'granted';
  }

  readTextSync(name: string): string | null {
    const entry = this.entries.get(name);
    return entry?.kind === 'file' ? entry.content : null;
  }

  listEntryNames(): string[] {
    return Array.from(this.entries.keys());
  }

  getSubdirSync(name: string): InMemorySyncDirectoryHandle | null {
    const entry = this.entries.get(name);
    return entry?.kind === 'directory' ? entry : null;
  }

  writeFileSync(name: string, text: string, lastModified = Date.now()) {
    this.entries.set(name, new InMemoryFileHandle(name, text, lastModified));
  }
}
