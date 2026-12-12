import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  define: {
    __VETCONNECT_API_BASE_URL__: JSON.stringify(
      process.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api/v1',
    ),
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/shared/lib/test-setup.ts',
    // Browser E2E specs under e2e/ are Playwright tests, not Vitest tests.
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});
