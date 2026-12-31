import { describe, expect, it, vi } from 'vitest';
import { persistWorkflowStates } from '../../src/store/db';

describe('P-021: IndexedDB persistence failures are surfaced', () => {
  it('rejects or reports error when indexedDB.open fails during persistWorkflowStates', async () => {
    const origIdb = globalThis.indexedDB;
    // Simulate broken IndexedDB environment; if dbPromise was already cached this may pass silently or reject.
    Object.defineProperty(globalThis, 'indexedDB', {
      configurable: true,
      value: {
        open: vi.fn(() => {
          throw new Error('QuotaExceededError');
        }),
      },
    });
    try {
      let threw = false;
      try {
        await persistWorkflowStates([
          { id: 'todo', name: 'Todo', color: '#A1A1AA', category: 'unstarted', position: 0 },
        ]);
      } catch {
        threw = true;
      }
      expect(threw).toBe(true);
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', {
        configurable: true,
        value: origIdb,
      });
    }
  });
});
