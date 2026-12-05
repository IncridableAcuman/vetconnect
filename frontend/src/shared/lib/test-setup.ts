import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// jsdom does not implement scrolling APIs used by anchor navigation.
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn();
}

if (typeof window !== 'undefined') {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
}
