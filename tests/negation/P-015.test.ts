import { describe, expect, it } from 'vitest';
import { DEFAULT_WORKFLOW_STATES } from '../../src/data/seed';
import { mergeWorkspaceSnapshots } from '../../src/store/syncEngine';
import { WorkspaceSnapshot } from '../../src/types/issue';

describe('P-015: mergeWorkspaceSnapshots preserves remote edits to existing workflow states', () => {
  it('retains a remote rename/recolor of an existing state ID instead of always keeping local', () => {
    const local: WorkspaceSnapshot = {
      version: 2,
      exportedAt: 1000,
      projects: [],
      issues: [],
      workflowStates: DEFAULT_WORKFLOW_STATES.map((s) => ({ ...s })),
    };
    const remote: WorkspaceSnapshot = {
      version: 2,
      exportedAt: 5000,
      projects: [],
      issues: [],
      workflowStates: DEFAULT_WORKFLOW_STATES.map((s) =>
        s.id === 'in_progress'
          ? { ...s, name: 'Doing Now', color: '#10B981', description: 'Renamed remotely' }
          : { ...s }
      ),
    };
    const { merged } = mergeWorkspaceSnapshots(local, remote);
    const mergedState = merged.workflowStates?.find((s) => s.id === 'in_progress');
    expect(mergedState?.name).toBe('Doing Now');
  });
});
