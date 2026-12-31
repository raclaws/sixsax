import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { makeIssue, resetWorkspaceStore } from '../../src/test/helpers';

describe('P-028: undoStack snapshot size on deleting a heavily used status', () => {
  it('avoids storing full copies of unchanged descriptions/notes on 250 reassigned issues', () => {
    resetWorkspaceStore();
    const interview = workspaceStore.createWorkflowState({
      name: 'Interview',
      category: 'started',
    })!;
    const bigDesc = 'x'.repeat(2000);
    const issues = Array.from({ length: 250 }, (_, idx) =>
      makeIssue({
        id: `ENG-${idx + 1}`,
        number: idx + 1,
        status: interview.id,
        description: bigDesc,
      })
    );
    resetWorkspaceStore({ workflowStates: workspaceStore.workflowStates, issues });
    workspaceStore.deleteWorkflowState(interview.id);
    const serializedUndoBytes = JSON.stringify(workspaceStore.undoStack).length;
    // 250 issues * 2KB description = ~500KB just to undo a status string change.
    expect(serializedUndoBytes).toBeLessThan(100_000);
  });
});
