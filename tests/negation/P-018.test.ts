import { describe, expect, it } from 'vitest';
import { validateWorkspaceSnapshot } from '../../src/store/db';
import {
  parseIssueMarkdownPatch,
  serializeIssueToMarkdown,
} from '../../src/store/syncEngine';
import { makeIssue } from '../../src/test/helpers';

describe('P-018: workflow state IDs cannot inject YAML frontmatter keys', () => {
  it('prevents a newline-bearing status ID from overwriting priority in Markdown round-trip', () => {
    const evilId = 'st_ok\npriority: urgent';
    const rawSnapshot = {
      version: 2,
      exportedAt: Date.now(),
      projects: [],
      workflowStates: [
        { id: evilId, name: 'Evil', color: '#10B981', category: 'started', position: 0 },
      ],
      issues: [makeIssue({ id: 'ENG-1', number: 1, status: evilId, priority: 'low' })],
    };
    // Either validation rejects the unsafe ID or Markdown round-trip preserves priority: low.
    let validated;
    try {
      validated = validateWorkspaceSnapshot(rawSnapshot);
    } catch {
      return;
    }
    const md = serializeIssueToMarkdown(validated.issues[0], new Map(), new Map());
    const parsed = parseIssueMarkdownPatch(md, validated.issues[0], new Set([evilId]));
    expect(parsed?.priority).toBe('low');
  });
});
