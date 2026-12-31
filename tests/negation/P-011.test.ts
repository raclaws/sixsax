import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { makeIssue, resetWorkspaceStore } from '../../src/test/helpers';

describe('P-011: patchIssues statusMoveOrdering="first" preserves batch order', () => {
  it('places batch [ENG-1, ENG-2] at the top in order [ENG-1, ENG-2], not reversed', () => {
    resetWorkspaceStore({
      statusMoveOrdering: 'first',
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, status: 'todo', sortOrder: 1000 }),
        makeIssue({ id: 'ENG-2', number: 2, status: 'todo', sortOrder: 2000 }),
        makeIssue({ id: 'ENG-3', number: 3, status: 'in_progress', sortOrder: 3000 }),
      ],
      activeView: 'all',
    });
    workspaceStore.patchIssues(['ENG-1', 'ENG-2'], { status: 'in_progress' }, 'Advance');
    const s1 = workspaceStore.issuesById.get('ENG-1')!.sortOrder;
    const s2 = workspaceStore.issuesById.get('ENG-2')!.sortOrder;
    expect(s1).toBeLessThan(s2);
  });
});
