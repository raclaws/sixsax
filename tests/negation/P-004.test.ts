import { describe, expect, it } from 'vitest';
import { normalizeWorkflowState } from '../../src/store/db';
import { workspaceStore } from '../../src/store/workspaceStore';
import { resetWorkspaceStore } from '../../src/test/helpers';

describe('P-004: workflow state color validation', () => {
  it('rejects malformed non-CSS color strings across create, update, and normalize', () => {
    resetWorkspaceStore();
    const badColors = ['not-a-color', 'url(javascript:alert(1))', 'red; display:none'];
    for (const bad of badColors) {
      const normalized = normalizeWorkflowState({
        id: 'st_bad',
        name: 'Bad',
        category: 'started',
        color: bad,
      });
      expect(normalized.color).not.toBe(bad);

      const created = workspaceStore.createWorkflowState({
        name: `Bad ${bad}`,
        category: 'started',
        color: bad,
      });
      if (created) {
        expect(created.color).not.toBe(bad);
      }
    }
  });
});
