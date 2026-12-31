import { describe, expect, it } from 'vitest';
import { getDueState, workspaceStore } from '../../src/store/workspaceStore';
import { resetWorkspaceStore } from '../../src/test/helpers';

describe('P-025: getDueState behavior when passed a custom completed status ID directly', () => {
  it('returns null if caller passes a custom completed status ID (e.g. Hired) instead of category', () => {
    resetWorkspaceStore();
    const hired = workspaceStore.createWorkflowState({
      name: 'Hired',
      category: 'completed',
    })!;
    const yesterday = Date.now() - 24 * 3600 * 1000;
    expect(getDueState(yesterday, hired.id)).toBeNull();
  });
});
