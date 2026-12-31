import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { resetWorkspaceStore } from '../../src/test/helpers';

describe('P-005: moving the default status to completed/canceled clears isDefault', () => {
  it('does not leave defaultIssueStatusId pointing at a completed or canceled status', () => {
    resetWorkspaceStore();
    workspaceStore.createWorkflowState({
      name: 'Ready',
      category: 'unstarted',
    });
    expect(workspaceStore.getStatusDef('todo').isDefault).toBe(true);
    const moved = workspaceStore.updateWorkflowState('todo', {
      category: 'completed',
    });
    expect(moved).toBe(true);
    const defaultCat = workspaceStore.getStatusCategory(
      workspaceStore.defaultIssueStatusId
    );
    expect(['backlog', 'unstarted', 'started']).toContain(defaultCat);
  });
});
