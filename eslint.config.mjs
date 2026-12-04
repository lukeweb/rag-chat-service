import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// npm packages that belong to the backend only (see the rules below that use this).
const SERVER_PACKAGES = {
  group: [
    "@qdrant/*", // vector database client
    "@huggingface/*", // local embedding model
    "pino",
    "pino-*", // logger
    "@next/env", // reads .env files (secrets)
    "dotenv",
    "dotenv/*", // reads .env files (secrets)
    "envalid", // checks the backend's environment variables
    "@ai-sdk/openai-compatible", // LLM provider: needs the API key
  ],
  message: "This is a backend package: use it only in server/ (the UI reaches the backend over HTTP).",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Allow `const { node, ...rest } = props` where `node` is only pulled out so it is NOT passed
      // on in `rest` (used in ui/chat/Markdown.tsx). Also allow parameters named `_something`: the
      // `_` prefix marks a parameter that is unused on purpose (e.g. not needed yet).
      "@typescript-eslint/no-unused-vars": ["warn", { ignoreRestSiblings: true, argsIgnorePattern: "^_" }],
    },
  },
  // ── Frontend / backend boundaries ─────────────────────────────────────────────────────────────
  // The project has three code folders (plus `app/` for routing):
  //   ui/      frontend: React components and browser-only code
  //   server/  backend: everything behind the API
  //   shared/  pure code both sides may use (types, schemas, small helpers)
  // `import/no-restricted-paths` resolves every import (`@/…` alias or relative `../..`) to a real
  // file path and reports it when it crosses a forbidden line. `eslint-plugin-import` is already
  // loaded by eslint-config-next, so this needs no extra dependency.
  {
    rules: {
      "import/no-restricted-paths": [
        "error",
        {
          zones: [
            {
              target: "./ui",
              from: "./server",
              message:
                "The UI talks to the backend over HTTP (/api/...), never by importing server code. Put code both sides need in shared/.",
            },
            {
              target: "./server",
              from: "./ui",
              message: "Backend code must not depend on the UI. Put code both sides need in shared/.",
            },
            {
              target: "./shared",
              from: ["./ui", "./server", "./app"],
              message: "shared/ is used by both sides, so it may only import other shared/ code.",
            },
            {
              target: "./app/api",
              from: "./ui",
              message: "Route Handlers are backend code: call server/, not the UI.",
            },
            {
              // Pages and layouts (everything in app/ except app/api/) are frontend.
              target: ["./app/*.{ts,tsx}", "./app/!(api)/**/*"],
              from: "./server",
              message: "Pages are frontend: they reach the backend over HTTP (/api/...), not by importing server/.",
            },
          ],
        },
      ],
    },
  },
  // The folder rules above only see OUR files. npm packages need their own rule: backend packages
  // must never be imported by code that can run in the browser (ui/, pages, shared/). They would put
  // server code (and, for the LLM provider, the API key handling) into the browser bundle, and
  // `server-only` can't catch it because that guard sits only in our own server/ files.
  // Add every new backend-only package here when you install it.
  {
    files: ["ui/**", "app/*.{ts,tsx}", "app/!(api)/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [SERVER_PACKAGES] }],
    },
  },
  // shared/ additionally stays framework-free, so the same code runs in the browser and on the server.
  // Packages that work on both sides (e.g. `ai`, `zod`) are fine.
  // (One block with both groups: for the same files, a later block would REPLACE this rule's
  // options, not add to them.)
  {
    files: ["shared/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            SERVER_PACKAGES,
            {
              group: ["react", "react-dom", "react/*", "react-dom/*", "next", "next/*", "server-only", "client-only"],
              message: "shared/ must not depend on React, Next.js or one side only.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
