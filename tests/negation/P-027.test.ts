import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { makeIssue, resetWorkspaceStore } from '../../src/test/helpers';

describe('P-027: createIssue and patchIssues validate status IDs against workflowStates', () => {
  it('does not persist a nonexistent status ID via createIssue or patchIssues', () => {
    resetWorkspaceStore({
      issues: [makeIssue({ id: 'ENG-1', number: 1, status: 'todo' })],
    });
    workspaceStore.patchIssues(['ENG-1'], { status: 'ghost_status' }, 'Bad update');
    expect(workspaceStore.issuesById.get('ENG-1')?.status).not.toBe('ghost_status');

    const created = workspaceStore.createIssue({
      title: 'Ghost',
      description: '',
      status: 'ghost_status',
      priority: 'medium',
      projectId: null,
    });
    expect(workspaceStore.workflowStatesById.has(created.status)).toBe(true);
  });
});
