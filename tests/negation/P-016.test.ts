import { describe, expect, it } from 'vitest';
import { DEFAULT_WORKFLOW_STATES } from '../../src/data/seed';
import { mergeWorkspaceSnapshots } from '../../src/store/syncEngine';
import { WorkspaceSnapshot } from '../../src/types/issue';

describe('P-016: mergeWorkspaceSnapshots preserves single default and single triage invariants', () => {
  it('ensures at most one isDefault state and at most one triage-category state after merge', () => {
    const local: WorkspaceSnapshot = {
      version: 2,
      exportedAt: 1000,
      projects: [],
      issues: [],
      workflowStates: DEFAULT_WORKFLOW_STATES.map((s) => ({ ...s })),
    };
    const remote: WorkspaceSnapshot = {
      version: 2,
      exportedAt: 2000,
      projects: [],
      issues: [],
      workflowStates: [
        ...DEFAULT_WORKFLOW_STATES.map((s) => ({ ...s, isDefault: undefined })),
        {
          id: 'st_remote_default',
          name: 'Ready',
          color: '#A1A1AA',
          category: 'unstarted',
          position: 1,
          isDefault: true,
        },
        {
          id: 'st_extra_triage',
          name: 'Triage 2',
          color: '#F59E0B',
          category: 'triage',
          position: 1,
        },
      ],
    };
    const { merged } = mergeWorkspaceSnapshots(local, remote);
    const defaults = (merged.workflowStates ?? []).filter((s) => s.isDefault);
    const triages = (merged.workflowStates ?? []).filter((s) => s.category === 'triage');
    expect(defaults.length).toBeLessThanOrEqual(1);
    expect(triages.length).toBeLessThanOrEqual(1);
  });
});
