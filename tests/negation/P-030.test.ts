import { describe, expect, it } from 'vitest';
import { pullWorkspaceFromDirectory } from '../../src/store/syncEngine';
import { InMemorySyncDirectoryHandle, makeIssue } from '../../src/test/helpers';

describe('P-030: Markdown pull ignores clock skew <= 1500ms between file.lastModified and updatedAt', () => {
  it('applies a legitimately newer Markdown edit even when filesystem timestamp is only 1000ms ahead', async () => {
    const dir = new InMemorySyncDirectoryHandle();
    const baseUpdatedAt = 1_700_000_000_000;
    const snap = {
      version: 2 as const,
      exportedAt: baseUpdatedAt,
      projects: [],
      issues: [
        makeIssue({
          id: 'ENG-1',
          number: 1,
          title: 'Original Title',
          status: 'todo',
          updatedAt: baseUpdatedAt,
        }),
      ],
    };
    dir.writeFileSync('cadence-workspace.json', JSON.stringify(snap), baseUpdatedAt);
    const issuesDir = await dir.getDirectoryHandle('issues', { create: true });
    (issuesDir as InMemorySyncDirectoryHandle).writeFileSync(
      'ENG-1.md',
      `---\nid: ENG-1\ntitle: "Edited in Editor"\nstatus: in_progress\npriority: medium\nupdatedAt: ${baseUpdatedAt + 1000}\n---\n\n# ENG-1\n`,
      baseUpdatedAt + 1000
    );
    const pulled = await pullWorkspaceFromDirectory(dir);
    expect(pulled.snapshot?.issues[0].status).toBe('in_progress');
  });
});
