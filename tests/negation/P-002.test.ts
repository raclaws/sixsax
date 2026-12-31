import { describe, expect, it } from 'vitest';
import { DEFAULT_WORKFLOW_STATES } from '../../src/data/seed';
import { workspaceStore } from '../../src/store/workspaceStore';
import { resetWorkspaceStore } from '../../src/test/helpers';

describe('P-002: position uniqueness and deterministic ordering', () => {
  it('keeps unique finite positions when sorting and adding after duplicate/non-finite positions', () => {
    resetWorkspaceStore({
      workflowStates: [
        ...DEFAULT_WORKFLOW_STATES,
        {
          id: 'st_dup_a',
          name: 'Alpha',
          color: '#10B981',
          category: 'started',
          position: 1,
        },
        {
          id: 'st_dup_b',
          name: 'Beta',
          color: '#22C55E',
          category: 'started',
          position: 1,
        },
        {
          id: 'st_inf',
          name: 'Inf',
          color: '#38BDF8',
          category: 'started',
          position: Number.POSITIVE_INFINITY,
        },
      ],
    });
    const added = workspaceStore.createWorkflowState({
      name: 'Gamma',
      category: 'started',
    })!;
    const started = workspaceStore.workflowStatesByCategory('started');
    const positions = started.map((s) => s.position);
    expect(positions.every((p) => Number.isFinite(p))).toBe(true);
    expect(new Set(positions).size).toBe(positions.length);
    expect(Number.isFinite(added.position)).toBe(true);
  });
});
