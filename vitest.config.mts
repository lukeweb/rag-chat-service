/**
 * Vitest configuration: how unit tests are run.
 *
 * Tests don't open a real browser. Instead they run in Node with "jsdom", a fake browser that gives
 * us `document`, `window`, clicks, typing, etc. That makes tests fast enough to run on every change.
 */
import { fileURLToPath } from "node:url";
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
    alias: {
      // Every file in `server/` starts with `import "server-only"`. Outside Next.js that package throws
      // on purpose ("this module cannot be imported from a Client Component"), because it can't tell
      // server from browser. Tests are not a browser bundle, so give them the package's own empty
      // version: the guard still works in `next build`, and tests can import server code.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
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
