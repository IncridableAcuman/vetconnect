import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const LOCAL_DEV_API_BASE_URL = 'http://localhost:8080/api/v1';
const SAME_ORIGIN_API_BASE_URL = '/api/v1';

function isLocalhostUrl(value: string): boolean {
  try {
    const { hostname } = new URL(value);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  } catch {
    return false;
  }
}

export default defineConfig(({ mode }) => {
  const loadedEnv = loadEnv(mode, process.cwd(), '');
  const configuredApiBaseUrl = (
    process.env.VITE_API_BASE_URL ?? loadedEnv.VITE_API_BASE_URL ?? ''
  ).trim();
  const isProduction = mode === 'production';
  // A developer .env may still contain localhost. Production builds must never
  // embed it, so sanitize once here and expose the safe value to the bundle.
  const apiBaseUrl = isProduction
    ? (configuredApiBaseUrl && !isLocalhostUrl(configuredApiBaseUrl)
        ? configuredApiBaseUrl
        : SAME_ORIGIN_API_BASE_URL)
    : (configuredApiBaseUrl || LOCAL_DEV_API_BASE_URL);

  return {
    define: {
      __VETCONNECT_API_BASE_URL__: JSON.stringify(apiBaseUrl),
    },
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 5173,
      host: true,
    },
  };
});
