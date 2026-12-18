import { fileURLToPath } from 'node:url';
import replace from '@rollup/plugin-replace';
import { configDefaults, defineConfig } from 'vitest/config';

const forksOnlyTests = [
  // Imports Next.js require-hook internals incompatible with Node VM contexts.
  'src/openapi/compatibility-routing.test.ts',
  // Relies on non-VM jsdom globals (window.top stubbing, performance.getEntriesByType).
  'src/tracker/index.test.ts',
];

export default defineConfig({
  plugins: [
    replace({
      __COLLECT_API_HOST__: '',
      __COLLECT_API_ENDPOINT__: '/api/send',
      delimiters: ['', ''],
      preventAssignment: true,
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          pool: 'vmForks',
          include: ['src/**/*.test.{ts,tsx}', 'tests/api/coverage/**/*.test.ts'],
          exclude: [...configDefaults.exclude, ...forksOnlyTests],
        },
      },
      {
        extends: true,
        test: {
          name: 'forks',
          pool: 'forks',
          include: forksOnlyTests,
        },
      },
    ],
  },
});
