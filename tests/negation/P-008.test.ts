import { describe, expect, it } from 'vitest';
import { validateWorkspaceSnapshot } from '../../src/store/db';
import { makeIssue } from '../../src/test/helpers';

describe('P-008: validateWorkspaceSnapshot enforces snapshot workflowStates membership', () => {
  it('rejects issues referencing built-in status "todo" when workflowStates explicitly omits "todo"', () => {
    const raw = {
      version: 2,
      exportedAt: Date.now(),
      projects: [],
      workflowStates: [
        { id: 'st_open', name: 'Open', color: '#A1A1AA', category: 'unstarted', position: 0, isDefault: true },
      ],
      issues: [makeIssue({ id: 'ENG-1', number: 1, status: 'todo' })],
    };
    expect(() => validateWorkspaceSnapshot(raw)).toThrow(/invalid status/i);
  });
});
