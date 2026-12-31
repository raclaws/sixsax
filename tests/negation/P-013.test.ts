import { describe, expect, it } from 'vitest';
import { DEFAULT_WORKFLOW_STATES } from '../../src/data/seed';
import { workspaceStore } from '../../src/store/workspaceStore';
import { resetWorkspaceStore } from '../../src/test/helpers';

describe('P-013: getStatusRank does not collide orphan status with real custom states', () => {
  it('places an unknown status rank distinct from custom backlog states', () => {
    resetWorkspaceStore({
      workflowStates: [
        ...DEFAULT_WORKFLOW_STATES,
        { id: 'st_bl_1', name: 'Later', color: '#71717A', category: 'backlog', position: 1 },
        { id: 'st_bl_2', name: 'Icebox', color: '#71717A', category: 'backlog', position: 2 },
      ],
    });
    const orphanRank = workspaceStore.getStatusRank('st_orphan_xyz');
    const backlogRanks = workspaceStore
      .workflowStatesByCategory('backlog')
      .map((s) => workspaceStore.getStatusRank(s.id));
    expect(backlogRanks).not.toContain(orphanRank);
  });
});
