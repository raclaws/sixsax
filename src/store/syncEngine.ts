import { DEFAULT_DOMAINS, DEFAULT_WORKFLOW_STATES } from '../data/seed';
import {
  CustomView,
  DomainDef,
  IssueData,
  IssuePriority,
  IssueStatus,
  IssueTemplate,
  LabelDef,
  Project,
  ProjectStatusDef,
  ProjectTemplate,
  ViewDisplayConfig,
  WorkflowStateDef,
  WorkspaceSnapshot,
} from '../types/issue';
import {
  normalizeIssueData,
  normalizeIssueTemplate,
  normalizeLabel,
  normalizeProject,
  normalizeProjectTemplate,
  normalizeViewDisplay,
  normalizeWorkflowState,
  validateWorkspaceSnapshot,
} from './db';
import {
  normalizeDomain,
  normalizeProjectStatus,
  resolveDomainList,
} from './storeHelpers';

export interface SyncDirectoryHandle {
  kind: 'directory';
  name: string;
  getFileHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<SyncFileHandle>;
  getDirectoryHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<SyncDirectoryHandle>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  values(): AsyncIterable<SyncDirectoryHandle | SyncFileHandle>;
  queryPermission?(desc: { mode: 'read' | 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?(desc: { mode: 'read' | 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>;
}

export interface SyncFileHandle {
  kind: 'file';
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{
    write(data: string | Blob | BufferSource): Promise<void>;
    close(): Promise<void>;
  }>;
}

export interface EncryptedVaultEnvelope {
  format: 'cadence-vault-v1';
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  compressed: boolean;
  salt: string;
  iv: string;
  ciphertext: string;
  revision: number;
  updatedAt: number;
}

export interface MergeSummary {
  merged: WorkspaceSnapshot;
  addedIssues: number;
  updatedIssues: number;
  addedProjects: number;
  updatedProjects: number;
}

const PBKDF2_ITERATIONS = 210_000;

export function isFileSystemSyncSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker ===
      'function'
  );
}

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isWebCryptoSupported(): boolean {
  return typeof crypto !== 'undefined' && Boolean(crypto.subtle);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function compressUtf8(text: string): Promise<{ bytes: Uint8Array; compressed: boolean }> {
  const raw = new TextEncoder().encode(text);
  if (typeof CompressionStream === 'undefined') {
    return { bytes: raw, compressed: false };
  }
  try {
    const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'));
    const buf = await new Response(stream).arrayBuffer();
    return { bytes: new Uint8Array(buf), compressed: true };
  } catch {
    return { bytes: raw, compressed: false };
  }
}

async function decompressUtf8(bytes: Uint8Array, compressed: boolean): Promise<string> {
  if (!compressed || typeof DecompressionStream === 'undefined') {
    return new TextDecoder().decode(bytes);
  }
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  const stream = new Blob([safeCopy]).stream().pipeThrough(new DecompressionStream('gzip'));
  const buf = await new Response(stream).arrayBuffer();
  return new TextDecoder().decode(buf);
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  const saltCopy = new Uint8Array(salt.byteLength);
  saltCopy.set(salt);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltCopy,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usage
  );
}

export async function encryptWorkspaceVault(
  snapshot: WorkspaceSnapshot,
  passphrase: string,
  revision = 1
): Promise<EncryptedVaultEnvelope> {
  if (!isWebCryptoSupported()) {
    throw new Error('Web Crypto API is unavailable in this browser context');
  }
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters');
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS, ['encrypt']);
  const { bytes, compressed } = await compressUtf8(JSON.stringify(snapshot));
  const payloadCopy = new Uint8Array(bytes.byteLength);
  payloadCopy.set(bytes);

  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    payloadCopy
  );

  return {
    format: 'cadence-vault-v1',
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    compressed,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    revision,
    updatedAt: Date.now(),
  };
}

export async function decryptWorkspaceVault(
  raw: unknown,
  passphrase: string
): Promise<{ snapshot: WorkspaceSnapshot; revision: number; updatedAt: number }> {
  if (!isWebCryptoSupported()) {
    throw new Error('Web Crypto API is unavailable in this browser context');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Encrypted vault must be a JSON object');
  }
  const env = raw as Partial<EncryptedVaultEnvelope>;
  if (
    env.format !== 'cadence-vault-v1' ||
    typeof env.salt !== 'string' ||
    typeof env.iv !== 'string' ||
    typeof env.ciphertext !== 'string'
  ) {
    throw new Error('Unrecognized encrypted vault format');
  }
  if (!passphrase) {
    throw new Error('Enter your vault passphrase to decrypt');
  }

  const salt = base64ToBytes(env.salt);
  const iv = base64ToBytes(env.iv);
  const ciphertext = base64ToBytes(env.ciphertext);
  const iterations =
    typeof env.iterations === 'number' && env.iterations > 0
      ? env.iterations
      : PBKDF2_ITERATIONS;

  const key = await deriveAesKey(passphrase, salt, iterations, ['decrypt']);
  const ivCopy = new Uint8Array(iv.byteLength);
  ivCopy.set(iv);
  const cipherCopy = new Uint8Array(ciphertext.byteLength);
  cipherCopy.set(ciphertext);

  let plaintextBuf: ArrayBuffer;
  try {
    plaintextBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivCopy },
      key,
      cipherCopy
    );
  } catch {
    throw new Error('Incorrect passphrase or corrupted encrypted vault');
  }

  const jsonText = await decompressUtf8(
    new Uint8Array(plaintextBuf),
    Boolean(env.compressed)
  );
  const parsed: unknown = JSON.parse(jsonText);
  return {
    snapshot: validateWorkspaceSnapshot(parsed),
    revision: typeof env.revision === 'number' ? env.revision : 1,
    updatedAt: typeof env.updatedAt === 'number' ? env.updatedAt : Date.now(),
  };
}

export function mergeWorkspaceSnapshots(
  local: WorkspaceSnapshot,
  remote: WorkspaceSnapshot
): MergeSummary {
  const issueMap = new Map<string, IssueData>();
  for (const issue of local.issues) {
    issueMap.set(issue.id, normalizeIssueData(issue));
  }

  let addedIssues = 0;
  let updatedIssues = 0;
  for (const rRaw of remote.issues) {
    const r = normalizeIssueData(rRaw);
    const existing = issueMap.get(r.id);
    if (!existing) {
      issueMap.set(r.id, r);
      addedIssues++;
    } else if (r.updatedAt > existing.updatedAt) {
      issueMap.set(r.id, r);
      updatedIssues++;
    }
  }

  const projectMap = new Map<string, Project>();
  for (const p of local.projects) {
    projectMap.set(p.id, normalizeProject(p));
  }
  let addedProjects = 0;
  let updatedProjects = 0;
  for (const rRaw of remote.projects) {
    const r = normalizeProject(rRaw);
    const existing = projectMap.get(r.id);
    if (!existing) {
      projectMap.set(r.id, r);
      addedProjects++;
    } else if ((r.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
      projectMap.set(r.id, r);
      updatedProjects++;
    }
  }

  const labelMap = new Map<string, LabelDef>();
  for (const l of local.labels ?? []) labelMap.set(l.id, normalizeLabel(l));
  for (const l of remote.labels ?? []) {
    if (!labelMap.has(l.id)) labelMap.set(l.id, normalizeLabel(l));
  }

  const viewMap = new Map<string, CustomView>();
  for (const v of local.customViews ?? []) viewMap.set(v.id, v);
  for (const v of remote.customViews ?? []) {
    if (!viewMap.has(v.id)) viewMap.set(v.id, v);
  }

  const viewConfigs: Record<string, ViewDisplayConfig> = {};
  for (const [k, v] of Object.entries(remote.viewConfigs ?? {})) {
    viewConfigs[k] = normalizeViewDisplay(v);
  }
  for (const [k, v] of Object.entries(local.viewConfigs ?? {})) {
    viewConfigs[k] = normalizeViewDisplay(v);
  }

  const localExportedAt = local.exportedAt ?? 0;
  const remoteExportedAt = remote.exportedAt ?? 0;
  const remoteIsNewer = remoteExportedAt > localExportedAt;
  const remoteIsStrictlyOlder =
    (local.workflowStates?.length ?? 0) > 0 && remoteExportedAt < localExportedAt;
  const referencedIssueStatuses = new Set<string>(
    Array.from(issueMap.values()).map((i) => i.status)
  );
  const ACTIVE_DEFAULT_CATEGORIES = new Set(['backlog', 'unstarted', 'started']);

  const workflowMap = new Map<string, WorkflowStateDef>();
  const defaultWinnerSide = new Map<string, 'local' | 'remote'>();
  const sideById = new Map<string, 'local' | 'remote'>();

  for (const sRaw of local.workflowStates ?? []) {
    const s = normalizeWorkflowState(sRaw);
    workflowMap.set(s.id, s);
    sideById.set(s.id, 'local');
    if (s.isDefault) defaultWinnerSide.set(s.id, 'local');
  }
  for (const sRaw of remote.workflowStates ?? []) {
    const r = normalizeWorkflowState(sRaw);
    const existing = workflowMap.get(r.id);
    if (!existing) {
      // Do not resurrect locally deleted states from a strictly older remote snapshot
      // unless an issue in the merged dataset still references that status.
      if (remoteIsStrictlyOlder && !referencedIssueStatuses.has(r.id)) {
        continue;
      }
      // Enforce single triage-category state when merging different triage IDs.
      if (r.category === 'triage') {
        const existingTriage = Array.from(workflowMap.values()).find(
          (w) => w.category === 'triage'
        );
        if (existingTriage && !referencedIssueStatuses.has(r.id)) {
          if (remoteIsNewer && !referencedIssueStatuses.has(existingTriage.id)) {
            workflowMap.delete(existingTriage.id);
            sideById.delete(existingTriage.id);
          } else {
            continue;
          }
        } else if (existingTriage) {
          // Existing triage already occupies the category; keep existing.
          continue;
        }
      }
      workflowMap.set(r.id, r);
      sideById.set(r.id, 'remote');
      if (r.isDefault) defaultWinnerSide.set(r.id, 'remote');
    } else {
      const rTs = r.updatedAt ?? remoteExportedAt;
      const lTs = existing.updatedAt ?? localExportedAt;
      if (rTs > lTs) {
        workflowMap.set(r.id, r);
        sideById.set(r.id, 'remote');
        if (r.isDefault) defaultWinnerSide.set(r.id, 'remote');
        else defaultWinnerSide.delete(r.id);
      }
    }
  }

  // Enforce single active isDefault across merged workflow states.
  const mergedStates = Array.from(workflowMap.values());
  const activeDefaults = mergedStates.filter(
    (s) => s.isDefault && ACTIVE_DEFAULT_CATEGORIES.has(s.category)
  );
  let chosenDefaultId: string | null = null;
  if (activeDefaults.length === 1) {
    chosenDefaultId = activeDefaults[0].id;
  } else if (activeDefaults.length > 1) {
    const preferredSide = remoteIsNewer ? 'remote' : 'local';
    const preferred =
      activeDefaults.find((s) => defaultWinnerSide.get(s.id) === preferredSide) ??
      activeDefaults[0];
    chosenDefaultId = preferred.id;
  }
  const normalizedMergedStates = mergedStates.map((s) => ({
    ...s,
    isDefault: s.id === chosenDefaultId ? true : undefined,
  }));
  const hasWorkflowStates = normalizedMergedStates.length > 0;

  const issueTemplateMap = new Map<string, IssueTemplate>();
  for (const t of local.issueTemplates ?? []) {
    issueTemplateMap.set(t.id, normalizeIssueTemplate(t));
  }
  for (const t of remote.issueTemplates ?? []) {
    const r = normalizeIssueTemplate(t);
    const existing = issueTemplateMap.get(r.id);
    if (!existing || r.updatedAt > existing.updatedAt) {
      issueTemplateMap.set(r.id, r);
    }
  }

  const projectTemplateMap = new Map<string, ProjectTemplate>();
  for (const t of local.projectTemplates ?? []) {
    projectTemplateMap.set(t.id, normalizeProjectTemplate(t));
  }
  for (const t of remote.projectTemplates ?? []) {
    const r = normalizeProjectTemplate(t);
    const existing = projectTemplateMap.get(r.id);
    if (!existing || r.updatedAt > existing.updatedAt) {
      projectTemplateMap.set(r.id, r);
    }
  }

  const projectStatusMap = new Map<string, ProjectStatusDef>();
  for (const psRaw of local.projectStatuses ?? []) {
    const ps = normalizeProjectStatus(psRaw);
    projectStatusMap.set(ps.id, ps);
  }
  for (const psRaw of remote.projectStatuses ?? []) {
    const r = normalizeProjectStatus(psRaw);
    const existing = projectStatusMap.get(r.id);
    if (!existing) {
      projectStatusMap.set(r.id, r);
    } else if ((r.updatedAt ?? remoteExportedAt) > (existing.updatedAt ?? localExportedAt)) {
      projectStatusMap.set(r.id, r);
    }
  }
  const mergedProjectStatuses = Array.from(projectStatusMap.values());

  const domainMap = new Map<string, DomainDef>();
  for (const dRaw of local.domains ?? []) {
    const d = normalizeDomain(dRaw);
    domainMap.set(d.id, d);
  }
  for (const dRaw of remote.domains ?? []) {
    const r = normalizeDomain(dRaw);
    const existing = domainMap.get(r.id);
    if (!existing) {
      domainMap.set(r.id, r);
    } else {
      const remoteNewer =
        (r.updatedAt ?? remoteExportedAt) > (existing.updatedAt ?? localExportedAt);
      const winner = remoteNewer ? r : existing;
      domainMap.set(r.id, {
        ...winner,
        nextIssueNumber: Math.max(existing.nextIssueNumber, r.nextIssueNumber),
      });
    }
  }
  const hasDomains = (local.domains?.length ?? 0) > 0 || (remote.domains?.length ?? 0) > 0;
  const mergedDomains = hasDomains
    ? resolveDomainList(Array.from(domainMap.values()), DEFAULT_DOMAINS)
    : [];

  const mergedIssues = Array.from(issueMap.values()).sort(
    (a, b) => b.number - a.number
  );

  return {
    merged: {
      version: 2,
      exportedAt: Date.now(),
      ...(mergedDomains.length > 0 ? { domains: mergedDomains } : {}),
      projects: Array.from(projectMap.values()),
      ...(hasWorkflowStates ? { workflowStates: normalizedMergedStates } : {}),
      ...(mergedProjectStatuses.length > 0 ? { projectStatuses: mergedProjectStatuses } : {}),
      labels: Array.from(labelMap.values()),
      customViews: Array.from(viewMap.values()),
      viewConfigs,
      issueTemplates: Array.from(issueTemplateMap.values()),
      projectTemplates: Array.from(projectTemplateMap.values()),
      issues: mergedIssues,
    },
    addedIssues,
    updatedIssues,
    addedProjects,
    updatedProjects,
  };
}

function escapeYamlScalar(value: string): string {
  return JSON.stringify(value);
}

export function serializeIssueToMarkdown(
  issue: IssueData,
  projectsById: Map<string, Project>,
  labelsById: Map<string, LabelDef>
): string {
  const projectName = issue.projectId
    ? projectsById.get(issue.projectId)?.name ?? issue.projectId
    : '';
  const labelNames = issue.labels.map((id) => labelsById.get(id)?.name ?? id);
  const lines = [
    '---',
    `id: ${issue.id}`,
    `number: ${issue.number}`,
    `title: ${escapeYamlScalar(issue.title)}`,
    `status: ${/[\r\n\0:"']/.test(issue.status) ? escapeYamlScalar(issue.status) : issue.status}`,
    `priority: ${issue.priority}`,
    `projectId: ${issue.projectId ?? 'null'}`,
    ...(projectName ? [`project: ${escapeYamlScalar(projectName)}`] : []),
    `parentId: ${issue.parentId ?? 'null'}`,
    `focused: ${issue.focused ? 'true' : 'false'}`,
    `estimate: ${issue.estimate ?? 'null'}`,
    `dueDate: ${issue.dueDate ?? 'null'}`,
    `labels: ${JSON.stringify(issue.labels)}`,
    ...(labelNames.length > 0 ? [`labelNames: ${JSON.stringify(labelNames)}`] : []),
    `createdAt: ${issue.createdAt}`,
    `updatedAt: ${issue.updatedAt}`,
    '---',
    '',
    `# ${issue.id} · ${issue.title}`,
    '',
    issue.description || '_No description._',
  ];

  const userNotes = issue.notes.filter((n) => n.kind === 'note');
  if (userNotes.length > 0) {
    lines.push('', '## Notes', '');
    for (const note of userNotes) {
      lines.push(
        `### ${new Date(note.createdAt).toISOString()}`,
        note.body,
        ''
      );
    }
  }

  return `${lines.join('\n')}\n`;
}

const DEFAULT_VALID_STATUSES = new Set<string>(
  DEFAULT_WORKFLOW_STATES.map((s) => s.id)
);

export function parseIssueMarkdownPatch(
  rawText: string,
  base?: IssueData,
  validStatuses: ReadonlySet<string> = DEFAULT_VALID_STATUSES
): Partial<IssueData> | null {
  const fmMatch = rawText.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!fmMatch) return null;

  const meta: Record<string, string> = {};
  for (const line of fmMatch[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim();
    meta[k] = v;
  }

  const id = meta.id;
  if (!id) return null;

  const parseScalar = (val: string | undefined): string => {
    if (!val) return '';
    if (val.startsWith('"') && val.endsWith('"')) {
      try {
        return String(JSON.parse(val));
      } catch {
        return val.slice(1, -1);
      }
    }
    return val;
  };

  let body = fmMatch[2].replace(/^\s*# [^\n]*\n+/, '');
  const notesSplitIdx = body.indexOf('\n## Notes\n');
  if (notesSplitIdx !== -1) {
    body = body.slice(0, notesSplitIdx);
  }
  const cleanDesc = body.trim() === '_No description._' ? '' : body.trim();

  const updatedAtNum = Number(meta.updatedAt);
  const validPriorities = new Set<IssuePriority>([
    'urgent',
    'high',
    'medium',
    'low',
    'none',
  ]);

  const parsedTitle = parseScalar(meta.title);
  const parsedStatus = parseScalar(meta.status);
  const fallbackStatus =
    base?.status && validStatuses.has(base.status)
      ? base.status
      : validStatuses.values().next().value;
  const patch: Partial<IssueData> = {
    id,
    title: parsedTitle || base?.title || id,
    description: cleanDesc,
    status: validStatuses.has(parsedStatus as IssueStatus)
      ? (parsedStatus as IssueStatus)
      : (fallbackStatus as IssueStatus),
    priority: validPriorities.has(meta.priority as IssuePriority)
      ? (meta.priority as IssuePriority)
      : base?.priority ?? 'none',
    focused:
      meta.focused === 'true'
        ? true
        : meta.focused === 'false'
          ? false
          : base?.focused ?? false,
    updatedAt: Number.isFinite(updatedAtNum) ? updatedAtNum : Date.now(),
  };

  return patch;
}

async function writeFileText(
  dir: SyncDirectoryHandle,
  name: string,
  text: string
): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true });
  const writable = await fh.createWritable();
  await writable.write(text);
  await writable.close();
}

async function readFileTextIfExists(
  dir: SyncDirectoryHandle,
  name: string
): Promise<{ text: string; lastModified: number } | null> {
  try {
    const fh = await dir.getFileHandle(name, { create: false });
    const file = await fh.getFile();
    return { text: await file.text(), lastModified: file.lastModified };
  } catch {
    return null;
  }
}

export async function pickSyncDirectory(): Promise<SyncDirectoryHandle> {
  if (!isFileSystemSyncSupported()) {
    throw new Error(
      'Local folder sync requires a Chromium desktop browser outside a restricted iframe'
    );
  }
  const picker = (
    window as unknown as {
      showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<SyncDirectoryHandle>;
    }
  ).showDirectoryPicker;

  try {
    return await picker({ mode: 'readwrite' });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'SecurityError') {
      throw new Error(
        'Browser blocked folder picker inside this embedded frame. Open Cadence in a new tab to connect a folder.'
      );
    }
    throw err;
  }
}

export async function verifyDirectoryPermission(
  handle: SyncDirectoryHandle,
  mode: 'read' | 'readwrite'
): Promise<boolean> {
  if (!handle.queryPermission || !handle.requestPermission) return true;
  const current = await handle.queryPermission({ mode });
  if (current === 'granted') return true;
  const requested = await handle.requestPermission({ mode });
  return requested === 'granted';
}

export async function pushWorkspaceToDirectory(
  root: SyncDirectoryHandle,
  snapshot: WorkspaceSnapshot,
  options?: { passphrase?: string | null; revision?: number }
): Promise<{ filesWritten: number; vaultWritten: boolean }> {
  const projectsById = new Map(snapshot.projects.map((p) => [p.id, p]));
  const labelsById = new Map((snapshot.labels ?? []).map((l) => [l.id, l]));

  await writeFileText(
    root,
    'cadence-workspace.json',
    JSON.stringify(snapshot, null, 2)
  );

  const readme = [
    '# Cadence Solo Workspace',
    '',
    `Synced ${snapshot.issues.length} issues across ${snapshot.projects.length} projects at ${new Date(snapshot.exportedAt).toISOString()}.`,
    '',
    '- `cadence-workspace.json`: Canonical workspace snapshot.',
    '- `issues/*.md`: Git-friendly per-issue Markdown files with YAML frontmatter.',
    '- `.cadence-vault.json`: Optional AES-256-GCM encrypted snapshot when a vault passphrase is active.',
    '',
    '## Git Workflow',
    '```bash',
    'git init && git add . && git commit -m "chore: sync cadence workspace"',
    '```',
    '',
  ].join('\n');
  await writeFileText(root, 'README.md', readme);

  const issuesDir = await root.getDirectoryHandle('issues', { create: true });
  const activeFilenames = new Set<string>();
  let filesWritten = 2;

  for (const issue of snapshot.issues) {
    const filename = `${issue.id}.md`;
    activeFilenames.add(filename);
    await writeFileText(
      issuesDir,
      filename,
      serializeIssueToMarkdown(issue, projectsById, labelsById)
    );
    filesWritten++;
  }

  for await (const entry of issuesDir.values()) {
    if (entry.kind === 'file' && entry.name.endsWith('.md') && !activeFilenames.has(entry.name)) {
      try {
        await issuesDir.removeEntry(entry.name);
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  let vaultWritten = false;
  if (options?.passphrase) {
    const vault = await encryptWorkspaceVault(
      snapshot,
      options.passphrase,
      options.revision ?? 1
    );
    await writeFileText(root, '.cadence-vault.json', JSON.stringify(vault, null, 2));
    vaultWritten = true;
    filesWritten++;
  }

  return { filesWritten, vaultWritten };
}

export async function pullWorkspaceFromDirectory(
  root: SyncDirectoryHandle,
  passphrase?: string | null
): Promise<{
  snapshot: WorkspaceSnapshot | null;
  source: 'json' | 'vault' | 'markdown' | 'empty';
  markdownPatchesApplied: number;
}> {
  let snapshot: WorkspaceSnapshot | null = null;
  let source: 'json' | 'vault' | 'markdown' | 'empty' = 'empty';

  const jsonFile = await readFileTextIfExists(root, 'cadence-workspace.json');
  if (jsonFile) {
    const parsed: unknown = JSON.parse(jsonFile.text);
    snapshot = validateWorkspaceSnapshot(parsed);
    source = 'json';
  } else if (passphrase) {
    const vaultFile = await readFileTextIfExists(root, '.cadence-vault.json');
    if (vaultFile) {
      const parsed: unknown = JSON.parse(vaultFile.text);
      const decrypted = await decryptWorkspaceVault(parsed, passphrase);
      snapshot = decrypted.snapshot;
      source = 'vault';
    }
  }

  let markdownPatchesApplied = 0;
  try {
    const issuesDir = await root.getDirectoryHandle('issues', { create: false });
    if (snapshot) {
      const validStatuses =
        snapshot.workflowStates && snapshot.workflowStates.length > 0
          ? new Set<string>(snapshot.workflowStates.map((s) => s.id))
          : new Set<string>(DEFAULT_VALID_STATUSES);
      const byId = new Map(snapshot.issues.map((i) => [i.id, i]));
      for await (const entry of issuesDir.values()) {
        if (entry.kind !== 'file' || !entry.name.endsWith('.md')) continue;
        const file = await entry.getFile();
        const text = await file.text();
        const idGuess = entry.name.slice(0, -3);
        const existing = byId.get(idGuess);
        const patch = parseIssueMarkdownPatch(text, existing, validStatuses);
        if (!patch || !patch.id) continue;
        if (existing && file.lastModified > existing.updatedAt + 1500) {
          byId.set(existing.id, {
            ...existing,
            title: patch.title ?? existing.title,
            description: patch.description ?? existing.description,
            status: patch.status ?? existing.status,
            priority: patch.priority ?? existing.priority,
            focused: patch.focused ?? existing.focused,
            updatedAt: file.lastModified,
          });
          markdownPatchesApplied++;
          source = 'markdown';
        }
      }
      if (markdownPatchesApplied > 0) {
        snapshot = {
          ...snapshot,
          issues: Array.from(byId.values()),
        };
      }
    }
  } catch {
    // No issues/ directory yet
  }

  return { snapshot, source, markdownPatchesApplied };
}
