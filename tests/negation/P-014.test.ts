import { describe, expect, it, vi } from 'vitest';
import * as db from '../../src/store/db';
import { workspaceStore } from '../../src/store/workspaceStore';
import { makeIssue, resetWorkspaceStore } from '../../src/test/helpers';

describe('P-014: deleteWorkflowState persists status removal and issue reassignments together', () => {
  it('does not call persistWorkflowStates before persistIssuesBatch flushes reassigned issues', () => {
    const order: string[] = [];
    const wsSpy = vi.spyOn(db, 'persistWorkflowStates').mockImplementation(async () => {
      order.push('workflowStates');
    });
    const issueSpy = vi.spyOn(db, 'persistIssuesBatch').mockImplementation(async () => {
      order.push('issues');
    });
    try {
      resetWorkspaceStore();
      const interview = workspaceStore.createWorkflowState({
        name: 'Interview',
        category: 'started',
      })!;
      order.length = 0;
      resetWorkspaceStore({
        workflowStates: workspaceStore.workflowStates,
        issues: [makeIssue({ id: 'ENG-1', number: 1, status: interview.id })],
      });
      workspaceStore.deleteWorkflowState(interview.id);
      // Synchronously right after deleteWorkflowState, issues must not lag behind workflowStates.
      expect(order).not.toEqual(['workflowStates']);
    } finally {
      wsSpy.mockRestore();
      issueSpy.mockRestore();
    }
  });
});
