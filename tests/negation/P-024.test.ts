import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { resetWorkspaceStore } from '../../src/test/helpers';

describe('P-024: deleteWorkflowState cleans up collapsedGroups and quickCreateDefaults', () => {
  it('removes status:<id> from collapsedGroups and clears quickCreateDefaults.status', () => {
    resetWorkspaceStore();
    const interview = workspaceStore.createWorkflowState({
      name: 'Interview',
      category: 'started',
    })!;
    workspaceStore.collapsedGroups.add(`status:${interview.id}`);
    workspaceStore.quickCreateDefaults = { status: interview.id };
    workspaceStore.quickCreateDefaultStatus = interview.id;

    workspaceStore.deleteWorkflowState(interview.id);
    expect(workspaceStore.collapsedGroups.has(`status:${interview.id}`)).toBe(false);
    expect(workspaceStore.quickCreateDefaults?.status).not.toBe(interview.id);
    expect(workspaceStore.quickCreateDefaultStatus).not.toBe(interview.id);
  });
});
