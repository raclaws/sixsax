import { describe, expect, it } from 'vitest';
import { DEFAULT_WORKFLOW_STATES } from '../../src/data/seed';
import { validateWorkspaceSnapshot } from '../../src/store/db';

describe('P-006: validateWorkspaceSnapshot rejects duplicate workflowState IDs', () => {
  it('throws or deduplicates when workflowStates contains duplicate IDs', () => {
    const raw = {
      version: 2,
      exportedAt: Date.now(),
      issues: [],
      projects: [],
      workflowStates: [
        ...DEFAULT_WORKFLOW_STATES,
        {
          id: 'in_progress',
          name: 'Shadow In Progress',
          color: '#EF4444',
          category: 'started',
          position: 9,
        },
      ],
    };
    expect(() => validateWorkspaceSnapshot(raw)).toThrow();
  });
});
