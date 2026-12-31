import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { makeIssue, resetWorkspaceStore } from '../../src/test/helpers';

describe('P-012: patchIssues deduplicates repeated issue IDs', () => {
  it('only records one activity note and shifts sortOrder once when ids contains duplicates', () => {
    resetWorkspaceStore({
      statusMoveOrdering: 'first',
      issues: [makeIssue({ id: 'ENG-1', number: 1, status: 'todo', sortOrder: 1000 })],
    });
    workspaceStore.patchIssues(['ENG-1', 'ENG-1'], { status: 'in_progress' }, 'Advance');
    const issue = workspaceStore.issuesById.get('ENG-1')!;
    expect(issue.notes).toHaveLength(1);
    expect(issue.sortOrder).toBe(0);
  });
});
