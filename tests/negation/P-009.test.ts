import { describe, expect, it } from 'vitest';
import { normalizeWorkflowState } from '../../src/store/db';

describe('P-009: normalizeWorkflowState coerces non-boolean isDefault strictly', () => {
  it('does not treat string "false" as isDefault: true', () => {
    const state = normalizeWorkflowState({
      id: 'st_str',
      name: 'Stage',
      category: 'started',
      isDefault: 'false' as unknown as boolean,
    });
    expect(state.isDefault).toBeUndefined();
  });
});
