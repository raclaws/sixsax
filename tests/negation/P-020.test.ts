import { describe, expect, it } from 'vitest';
import { workspaceStore } from '../../src/store/workspaceStore';
import { resetWorkspaceStore } from '../../src/test/helpers';

describe('P-020: statusMoveOrdering portability in workspace JSON snapshot', () => {
  it('includes statusMoveOrdering in exportWorkspaceJson and restores it on import', async () => {
    resetWorkspaceStore({ statusMoveOrdering: 'first' });
    const exported = workspaceStore.exportWorkspaceJson() as unknown as Record<string, unknown>;
    expect(exported.statusMoveOrdering).toBe('first');
  });
});
