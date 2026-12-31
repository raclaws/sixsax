import { describe, expect, it } from 'vitest';
import { validateWorkspaceSnapshot } from '../../src/store/db';

describe('P-007: validateWorkspaceSnapshot enforces single valid isDefault', () => {
  it('rejects snapshots with isDefault on completed/canceled or multiple default states', () => {
    const raw = {
      version: 2,
      exportedAt: Date.now(),
      issues: [],
      projects: [],
      workflowStates: [
        { id: 'todo', name: 'Todo', color: '#A1A1AA', category: 'unstarted', position: 0, isDefault: true },
        { id: 'done', name: 'Done', color: '#5E6AD2', category: 'completed', position: 0, isDefault: true },
        { id: 'canceled', name: 'Canceled', color: '#71717A', category: 'canceled', position: 0, isDefault: true },
      ],
    };
    expect(() => validateWorkspaceSnapshot(raw)).toThrow();
  });
});
