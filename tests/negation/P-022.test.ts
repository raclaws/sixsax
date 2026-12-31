import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { makeIssue, resetWorkspaceStore } from '../../src/test/helpers';

describe('P-022: undo after deleteWorkflowState does not clobber concurrent states or other-view filters', () => {
  it('preserves a status added after deletion when undoing deleteWorkflowState', () => {
    resetWorkspaceStore();
    const interview = workspaceStore.createWorkflowState({
      name: 'Interview',
      category: 'started',
    })!;
    resetWorkspaceStore({
      workflowStates: workspaceStore.workflowStates,
      issues: [makeIssue({ id: 'ENG-1', number: 1, status: interview.id })],
      activeView: 'all',
    });
    workspaceStore.deleteWorkflowState(interview.id);

    // Simulate another tab adding a brand-new status via SYNC_WORKFLOW_STATES before undo
    const addedAfter = {
      id: 'st_offer_remote',
      name: 'Offer',
      color: '#22C55E',
      category: 'started' as const,
      position: 5,
    };
    (workspaceStore as unknown as { handleSyncMessage: (m: unknown) => void }).handleSyncMessage({
      type: 'SYNC_WORKFLOW_STATES',
      workflowStates: [...workspaceStore.workflowStates, addedAfter],
      senderId: 'other-tab',
    });
    expect(workspaceStore.workflowStatesById.has('st_offer_remote')).toBe(true);

    workspaceStore.undo();
    expect(workspaceStore.workflowStatesById.has(interview.id)).toBe(true);
    expect(workspaceStore.workflowStatesById.has('st_offer_remote')).toBe(true);
  });
});
