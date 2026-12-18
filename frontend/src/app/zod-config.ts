import { z } from 'zod';

// The production CSP keeps script-src strict (no 'unsafe-eval'). Zod's JIT
// probes the Function constructor, which is caught but still reported as a
// securitypolicyviolation in strict browsers, so disable JIT before any schema
// is created. This module must be imported before the app module graph.
z.config({ jitless: true });
