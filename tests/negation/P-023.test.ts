import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { makeIssue, resetWorkspaceStore } from '../../src/test/helpers';

describe('P-023: deleted/unknown custom completed status is not reclassified as unstarted', () => {
  it('does not count an unknown custom status ID as active/unstarted when showCompleted is false', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, status: 'st_deleted_hired_99ab' }),
      ],
      activeView: 'active',
    });
    // Today getStatusCategory returns 'unstarted' for any unrecognized custom ID.
    expect(workspaceStore.getStatusCategory('st_deleted_hired_99ab')).not.toBe('unstarted');
  });
});
