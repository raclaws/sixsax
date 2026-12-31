import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { resetWorkspaceStore } from '../../src/test/helpers';

describe('P-003: updateWorkflowState return value matches applied rename', () => {
  it('returns false when given a whitespace-only name instead of silently keeping current.name', () => {
    resetWorkspaceStore();
    const ok = workspaceStore.updateWorkflowState('todo', { name: '   ' });
    expect(ok).toBe(false);
    expect(workspaceStore.getStatusDef('todo').name).toBe('Todo');
  });
});
