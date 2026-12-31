import { describe, expect, it } from 'vitest';
import { DEFAULT_WORKFLOW_STATES } from '../../src/data/seed';
import { mergeWorkspaceSnapshots } from '../../src/store/syncEngine';
import { WorkspaceSnapshot } from '../../src/types/issue';

describe('P-017: mergeWorkspaceSnapshots does not resurrect locally deleted workflow state', () => {
  it('keeps a locally deleted custom state absent when merging an older remote snapshot', () => {
    const local: WorkspaceSnapshot = {
      version: 2,
      exportedAt: 5000,
      projects: [],
      issues: [],
      workflowStates: DEFAULT_WORKFLOW_STATES.map((s) => ({ ...s })),
    };
    const olderRemote: WorkspaceSnapshot = {
      version: 2,
      exportedAt: 1000,
      projects: [],
      issues: [],
      workflowStates: [
        ...DEFAULT_WORKFLOW_STATES.map((s) => ({ ...s })),
        {
          id: 'st_deleted_stage',
          name: 'Deleted Stage',
          color: '#10B981',
          category: 'started',
          position: 1,
        },
      ],
    };
    const { merged } = mergeWorkspaceSnapshots(local, olderRemote);
    expect(merged.workflowStates?.some((s) => s.id === 'st_deleted_stage')).toBe(false);
  });
});
