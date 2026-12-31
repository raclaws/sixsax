import { describe, expect, it } from 'vitest';
import { ALL_DEFAULT_LABELS, DEFAULT_PROJECTS } from '../data/seed';
import {
  normalizeProject,
  normalizeViewDisplay,
  validateWorkspaceSnapshot,
} from '../store/db';
import {
  decryptWorkspaceVault,
  encryptWorkspaceVault,
  mergeWorkspaceSnapshots,
  parseIssueMarkdownPatch,
  pullWorkspaceFromDirectory,
  pushWorkspaceToDirectory,
  serializeIssueToMarkdown,
} from '../store/syncEngine';
import { WorkspaceSnapshot } from '../types/issue';
import { InMemorySyncDirectoryHandle, makeDisplayConfig, makeIssue } from './helpers';

function makeSnapshot(overrides: Partial<WorkspaceSnapshot> = {}): WorkspaceSnapshot {
  return {
    version: 2,
    exportedAt: 1_700_000_000_000,
    projects: [...DEFAULT_PROJECTS],
    labels: [...ALL_DEFAULT_LABELS],
    customViews: [
      {
        id: 'view_1',
        name: 'Urgent Active',
        color: '#5E6AD2',
        filters: [{ id: 'f1', field: 'priority', operator: 'is', value: 'urgent' }],
        display: makeDisplayConfig({ groupBy: 'priority', subIssueMode: 'nested' }),
        createdAt: 1_700_000_000_000,
      },
    ],
    viewConfigs: {
      all: makeDisplayConfig({ groupBy: 'none', subIssueMode: 'nested' }),
    },
    issues: [
      makeIssue({
        id: 'ENG-10',
        number: 10,
        title: 'Encrypt local backup vault',
        description: 'Run `PBKDF2` + **AES-256-GCM** in browser.',
        status: 'in_progress',
        priority: 'urgent',
        labels: ['lbl_feature'],
        focused: true,
        notes: [
          {
            id: 'note_1',
            body: 'Checked compressed envelope round-trip',
            createdAt: 1_700_000_001_000,
            kind: 'note',
          },
        ],
      }),
    ],
    ...overrides,
  };
}

describe('Schema validation, Markdown sync, merge & AES-256-GCM vault', () => {
  describe('db normalization & validation', () => {
    it('normalizes legacy view configs to default subIssueMode="nested"', () => {
      const cfg = normalizeViewDisplay({ layoutMode: 'list', groupBy: 'status' });
      expect(cfg.subIssueMode).toBe('nested');
      expect(normalizeViewDisplay({ subIssueMode: 'hidden' }).subIssueMode).toBe(
        'hidden'
      );
    });

    it('rejects malformed snapshot payloads with clear errors', () => {
      expect(() => validateWorkspaceSnapshot([])).toThrow(
        'Backup root must be a JSON object'
      );
      expect(() => validateWorkspaceSnapshot({ version: 99, issues: [] })).toThrow(
        'Unsupported backup version'
      );
      expect(() =>
        validateWorkspaceSnapshot({
          version: 2,
          issues: [{ id: 'ENG-1', number: 1, title: 'x', status: 'bad', priority: 'none' }],
        })
      ).toThrow('invalid status');
    });

    it('normalizes legacy and rich project fields, sorts updates, and filters unsafe resource URLs', () => {
      const legacy = normalizeProject({
        id: 'proj_legacy',
        name: 'Legacy Project',
        description: 'Short summary',
        color: '#5E6AD2',
        status: 'in_progress',
        priority: 'high',
        targetDate: null,
        milestones: [],
        labels: [],
        updatedAt: 2000,
      });
      expect(legacy.overview).toBe('');
      expect(legacy.startDate).toBeNull();
      expect(legacy.health).toBeNull();
      expect(legacy.updates).toEqual([]);
      expect(legacy.resources).toEqual([]);

      const rich = normalizeProject({
        ...legacy,
        id: 'proj_rich',
        overview: 'Detailed spec\n- [ ] Task A',
        startDate: 1_700_000_000_000,
        updates: [
          { id: 'u1', health: 'on_track', body: 'Older', createdAt: 100 },
          { id: 'u2', health: 'at_risk', body: 'Newer', createdAt: 500 },
        ],
        resources: [
          { id: 'r1', title: 'Bad JS URL', url: 'javascript:alert(1)', createdAt: 10 },
          { id: 'r2', title: 'RFC Spec', url: 'https://linear.app/docs', createdAt: 20 },
        ],
      });

      expect(rich.health).toBe('at_risk');
      expect(rich.updates?.map((u) => u.id)).toEqual(['u2', 'u1']);
      expect(rich.resources).toHaveLength(1);
      expect(rich.resources?.[0].url).toBe('https://linear.app/docs');
    });
  });

  describe('AES-256-GCM + PBKDF2-SHA256 encrypted vault', () => {
    it('encrypts, compresses, and decrypts a workspace snapshot round-trip', async () => {
      const snapshot = makeSnapshot();
      const envelope = await encryptWorkspaceVault(snapshot, 'correct-horse-99', 4);

      expect(envelope.format).toBe('cadence-vault-v1');
      expect(envelope.cipher).toBe('AES-256-GCM');
      expect(envelope.kdf).toBe('PBKDF2-SHA256');
      expect(envelope.iterations).toBe(210_000);
      expect(envelope.revision).toBe(4);
      expect(envelope.ciphertext).not.toContain('Encrypt local backup vault');

      const decrypted = await decryptWorkspaceVault(envelope, 'correct-horse-99');
      expect(decrypted.revision).toBe(4);
      expect(decrypted.snapshot.issues).toHaveLength(1);
      expect(decrypted.snapshot.issues[0].title).toBe('Encrypt local backup vault');
      expect(decrypted.snapshot.customViews).toHaveLength(1);
      expect(decrypted.snapshot.viewConfigs?.all.subIssueMode).toBe('nested');
    });

    it('rejects short passphrases, wrong passphrases, and tampered ciphertexts', async () => {
      const snapshot = makeSnapshot();
      await expect(encryptWorkspaceVault(snapshot, 'abc')).rejects.toThrow(
        'Passphrase must be at least 4 characters'
      );

      const envelope = await encryptWorkspaceVault(snapshot, 'hunter2-vault');
      await expect(decryptWorkspaceVault(envelope, 'wrong-pass')).rejects.toThrow(
        'Incorrect passphrase'
      );

      const tampered = {
        ...envelope,
        ciphertext:
          envelope.ciphertext.slice(0, -4) +
          (envelope.ciphertext.endsWith('AAAA') ? 'BBBB' : 'AAAA'),
      };
      await expect(decryptWorkspaceVault(tampered, 'hunter2-vault')).rejects.toThrow(
        'Incorrect passphrase or corrupted encrypted vault'
      );
    });
  });

  describe('Snapshot merge & YAML Markdown round-trips', () => {
    it('merges remote additions and newer updatedAt issues without dropping local-only issues', () => {
      const local = makeSnapshot({
        issues: [
          makeIssue({ id: 'ENG-1', number: 1, title: 'Local newer', updatedAt: 5000 }),
          makeIssue({ id: 'ENG-2', number: 2, title: 'Local older', updatedAt: 1000 }),
          makeIssue({ id: 'ENG-3', number: 3, title: 'Local only', updatedAt: 2000 }),
        ],
      });
      const remote = makeSnapshot({
        issues: [
          makeIssue({ id: 'ENG-1', number: 1, title: 'Remote stale', updatedAt: 4000 }),
          makeIssue({ id: 'ENG-2', number: 2, title: 'Remote winner', updatedAt: 6000 }),
          makeIssue({ id: 'ENG-4', number: 4, title: 'Remote new', updatedAt: 3000 }),
        ],
      });

      const res = mergeWorkspaceSnapshots(local, remote);
      expect(res.addedIssues).toBe(1);
      expect(res.updatedIssues).toBe(1);
      const byId = new Map(res.merged.issues.map((i) => [i.id, i.title]));
      expect(byId.get('ENG-1')).toBe('Local newer');
      expect(byId.get('ENG-2')).toBe('Remote winner');
      expect(byId.get('ENG-3')).toBe('Local only');
      expect(byId.get('ENG-4')).toBe('Remote new');
    });

    it('serializes an issue to YAML frontmatter Markdown and parses edits cleanly', () => {
      const snapshot = makeSnapshot();
      const issue = snapshot.issues[0];
      const md = serializeIssueToMarkdown(
        issue,
        new Map(snapshot.projects.map((p) => [p.id, p])),
        new Map((snapshot.labels ?? []).map((l) => [l.id, l]))
      );

      expect(md).toContain('id: ENG-10');
      expect(md).toContain('title: "Encrypt local backup vault"');
      expect(md).toContain('## Notes');

      const editedMd = md
        .replace('title: "Encrypt local backup vault"', 'title: "Edited Vault Spec"')
        .replace('status: in_progress', 'status: done')
        .replace(
          'Run `PBKDF2` + **AES-256-GCM** in browser.',
          'Updated markdown body.'
        );
      const patch = parseIssueMarkdownPatch(editedMd);
      expect(patch).toMatchObject({
        id: 'ENG-10',
        title: 'Edited Vault Spec',
        status: 'done',
        description: 'Updated markdown body.',
      });
    });
  });

  describe('In-memory Local Folder Sync orchestration', () => {
    it('pushes JSON, README, issues/*.md, and .cadence-vault.json, prunes orphans, and pulls newer Markdown edits', async () => {
      const dir = new InMemorySyncDirectoryHandle('cadence-git');
      const issuesSubdir = (await dir.getDirectoryHandle('issues', {
        create: true,
      })) as InMemorySyncDirectoryHandle;
      issuesSubdir.writeFileSync('ENG-999.md', 'stale orphan');

      const snapshot = makeSnapshot();
      const pushRes = await pushWorkspaceToDirectory(dir, snapshot, {
        passphrase: 'folder-secret',
        revision: 2,
      });

      expect(pushRes.vaultWritten).toBe(true);
      expect(dir.readTextSync('cadence-workspace.json')).toContain('ENG-10');
      expect(dir.readTextSync('README.md')).toContain('Cadence Solo Workspace');
      expect(dir.readTextSync('.cadence-vault.json')).toContain('AES-256-GCM');
      expect(issuesSubdir.listEntryNames()).toEqual(['ENG-10.md']);

      // Simulate an external editor updating ENG-10.md later in time
      const currentMd = issuesSubdir.readTextSync('ENG-10.md')!;
      issuesSubdir.writeFileSync(
        'ENG-10.md',
        currentMd.replace(
          'title: "Encrypt local backup vault"',
          'title: "External Editor Update"'
        ),
        snapshot.issues[0].updatedAt + 5000
      );

      const pulled = await pullWorkspaceFromDirectory(dir, 'folder-secret');
      expect(pulled.source).toBe('markdown');
      expect(pulled.markdownPatchesApplied).toBe(1);
      expect(pulled.snapshot?.issues[0].title).toBe('External Editor Update');
    });
  });
});
