/**
 * Runs before every test file.
 */

// Adds readable DOM assertions such as `expect(element).toBeInTheDocument()` or `.toBeDisabled()`.
import "@testing-library/jest-dom/vitest";

import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// jsdom doesn't do layout, so it doesn't implement scrolling. Replace `scrollIntoView` (used by
// MessageList to follow new messages) with a mock function: it does nothing, but tests can check
// that it was called.
// Server tests (e.g. Route Handlers, marked `// @vitest-environment node`) run without a page, so
// there is no `Element` there: only add the mock when a page exists.
if (typeof Element !== "undefined") {
  Element.prototype.scrollIntoView = vi.fn();
}

// After each test, remove whatever that test rendered, so every test starts with an empty page.
afterEach(() => {
  cleanup();
});
