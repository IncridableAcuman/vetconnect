import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Must stay before the App import: it disables Zod's CSP-violating JIT probe
// before any module in the app graph creates a schema.
import '@/app/zod-config';
import { App } from '@/app/App';
import '@/app/styles/index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
