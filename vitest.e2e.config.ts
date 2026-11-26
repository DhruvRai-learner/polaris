import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: false,
        maxForks: 1,
        minForks: 1,
        isolate: true,
      },
    },
    fileParallelism: false,
    testTimeout: 60000,
    hookTimeout: 30000,
    teardownTimeout: 30000,
    include: ['tests/e2e/**/*.e2e.test.{ts,tsx}'],
    setupFiles: ['./tests/e2e/setup.ts'],
  },
});
