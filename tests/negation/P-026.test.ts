import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { resetWorkspaceStore } from '../../src/test/helpers';

describe('P-026: getCategoryDefaultStatusId always returns an existing status ID', () => {
  it('returns an ID present in workflowStates even when no state has category "canceled"', () => {
    resetWorkspaceStore({
      workflowStates: [
        { id: 'todo', name: 'Todo', color: '#A1A1AA', category: 'unstarted', position: 0, isDefault: true },
        { id: 'in_progress', name: 'In Progress', color: '#EAB308', category: 'started', position: 0 },
      ],
    });
    const canceledDefault = workspaceStore.getCategoryDefaultStatusId('canceled');
    expect(workspaceStore.workflowStatesById.has(canceledDefault)).toBe(true);
  });
});
