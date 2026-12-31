import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { makeIssue, resetWorkspaceStore } from '../../src/test/helpers';

describe('P-029: sortOrder precision under repeated statusMoveOrdering="first" shifts', () => {
  it('remains strictly decreasing across 500 consecutive advances', () => {
    resetWorkspaceStore({
      statusMoveOrdering: 'first',
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, status: 'todo', sortOrder: 1000 }),
        makeIssue({ id: 'ENG-2', number: 2, status: 'in_progress', sortOrder: 2000 }),
      ],
    });
    let prevOrder = workspaceStore.issuesById.get('ENG-1')!.sortOrder;
    for (let i = 0; i < 500; i++) {
      workspaceStore.patchIssues(['ENG-1'], { status: 'todo' }, 'Back');
      workspaceStore.patchIssues(['ENG-1'], { status: 'in_progress' }, 'Advance');
      const curOrder = workspaceStore.issuesById.get('ENG-1')!.sortOrder;
      expect(curOrder).toBeLessThan(prevOrder);
      expect(Number.isSafeInteger(curOrder)).toBe(true);
      prevOrder = curOrder;
    }
  });
});
