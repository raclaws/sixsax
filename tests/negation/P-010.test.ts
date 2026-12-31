import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { makeIssue, resetWorkspaceStore } from '../../src/test/helpers';

describe('P-010: deleteWorkflowState filter remapping preserves is_not semantics', () => {
  it('does not hide pre-existing In Progress issues when deleting Interview with status is_not Interview filter', () => {
    resetWorkspaceStore();
    const interview = workspaceStore.createWorkflowState({
      name: 'Interview',
      category: 'started',
    })!;
    resetWorkspaceStore({
      workflowStates: workspaceStore.workflowStates,
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, status: 'in_progress' }),
        makeIssue({ id: 'ENG-2', number: 2, status: interview.id }),
      ],
      activeView: 'all',
    });
    workspaceStore.addFilterRule({
      field: 'status',
      operator: 'is_not',
      value: interview.id,
    });
    expect(workspaceStore.filteredIssues.map((i) => i.id)).toEqual(['ENG-1']);

    workspaceStore.deleteWorkflowState(interview.id);
    // ENG-1 was never Interview; it must not vanish due to remapping is_not -> fallback.
    expect(workspaceStore.filteredIssues.some((i) => i.id === 'ENG-1')).toBe(true);
  });
});
