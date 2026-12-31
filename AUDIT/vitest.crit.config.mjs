import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
const root = process.cwd();
export default defineConfig({
  root,
  plugins: [react()],
  resolve: { alias: { '@': root } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: [
      'tests/negation/P-001.test.ts',
      'tests/negation/P-005.test.ts',
      'tests/negation/P-006.test.ts',
      'tests/negation/P-007.test.ts',
      'tests/negation/P-008.test.ts',
      'tests/negation/P-009.test.ts',
      'tests/negation/P-010.test.ts',
      'tests/negation/P-011.test.ts',
      'tests/negation/P-012.test.ts',
      'tests/negation/P-014.test.ts',
      'tests/negation/P-015.test.ts',
      'tests/negation/P-016.test.ts',
      'tests/negation/P-017.test.ts',
      'tests/negation/P-018.test.ts',
      'tests/negation/P-019.test.ts',
      'tests/negation/P-022.test.ts',
      'tests/negation/P-024.test.ts',
      'tests/negation/P-027.test.ts',
    ],
    restoreMocks: true,
    isolate: true,
  },
});
