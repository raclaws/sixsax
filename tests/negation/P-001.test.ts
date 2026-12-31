import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { resetWorkspaceStore } from '../../src/test/helpers';

describe('P-001: createWorkflowState generated ID uniqueness', () => {
  it('never collides when creating many same-named statuses in the same millisecond', () => {
    resetWorkspaceStore();
    const origNow = Date.now;
    Date.now = () => 1_700_000_000_000;
    try {
      // 2 base-36 chars = 1,296 slots; birthday paradox guarantees collisions well before 250.
      const seen = new Set<string>(workspaceStore.workflowStates.map((s) => s.id));
      let collisions = 0;
      for (let i = 0; i < 250; i++) {
        const created = workspaceStore.createWorkflowState({
          name: 'Stage',
          category: 'started',
        })!;
        if (seen.has(created.id)) {
          collisions++;
        }
        seen.add(created.id);
      }
      expect(collisions).toBe(0);
    } finally {
      Date.now = origNow;
    }
  });
});
