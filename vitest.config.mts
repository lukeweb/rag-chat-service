/**
 * Vitest configuration: how unit tests are run.
 *
 * Tests don't open a real browser. Instead they run in Node with "jsdom", a fake browser that gives
 * us `document`, `window`, clicks, typing, etc. That makes tests fast enough to run on every change.
 */
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    // Compiles JSX/TSX (React components) so the tests can render them.
    react(),
  ],
  resolve: {
    // Lets tests use the same `@/...` import alias as the app (read from tsconfig.json).
    tsconfigPaths: true,
  },
  test: {
    // The fake browser environment described above.
    environment: "jsdom",
    // A file that runs before every test file (adds extra matchers, cleans up between tests).
    setupFiles: ["./vitest.setup.ts"],
    // Only look for tests in our own code, never inside node_modules or build output.
    include: ["**/*.test.{ts,tsx}"],
    exclude: ["node_modules", ".next"],
  },
});
