import { describe, expect, it } from 'vitest';
import {
  parseIssueMarkdownPatch,
  pullWorkspaceFromDirectory,
} from '../../src/store/syncEngine';
import { InMemorySyncDirectoryHandle, makeIssue } from '../../src/test/helpers';

describe('P-019: Markdown patch respects custom validStatuses without resurrecting deleted defaults', () => {
  it('does not fall back to "todo" when "todo" is not in validStatuses, and pull rejects deleted default', async () => {
    const customSet = new Set(['st_open', 'st_done']);
    const patch = parseIssueMarkdownPatch(
      '---\nid: ENG-1\nstatus: unknown_stage\npriority: low\n---\n\n# ENG-1\n',
      undefined,
      customSet
    );
    expect(patch?.status).not.toBe('todo');

    const dir = new InMemorySyncDirectoryHandle();
    const snap = {
      version: 2 as const,
      exportedAt: 1000,
      projects: [],
      workflowStates: [
        { id: 'st_open', name: 'Open', color: '#A1A1AA', category: 'unstarted' as const, position: 0, isDefault: true },
      ],
      issues: [makeIssue({ id: 'ENG-1', number: 1, status: 'st_open', updatedAt: 1000 })],
    };
    dir.writeFileSync('cadence-workspace.json', JSON.stringify(snap), 1000);
    const issuesDir = await dir.getDirectoryHandle('issues', { create: true });
    (issuesDir as InMemorySyncDirectoryHandle).writeFileSync(
      'ENG-1.md',
      '---\nid: ENG-1\nstatus: todo\npriority: low\n---\n\n# ENG-1\n',
      10_000
    );
    const pulled = await pullWorkspaceFromDirectory(dir);
    expect(pulled.snapshot?.issues[0].status).toBe('st_open');
  });
});
