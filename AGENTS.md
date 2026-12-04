# AGENTS.md

Guidance for AI coding agents working in this repository.

## Project

`rag-chat-service` is a TypeScript chat service for Retrieval-Augmented Generation:
embed the query locally → retrieve chunks from a vector database → stream the LLM answer with sources.

Current state:

- **Frontend:** a working chat page (`app/page.tsx` → `ui/chat/`), similar to other LLM chat apps. It still
  talks to `MockChatTransport` (`ui/chat/mock-transport.ts`), an in-browser stand-in that streams a placeholder
  answer.
- **Backend:** just started. `POST /api/chat` exists (`app/api/chat/route.ts` → `server/chat/handle-chat.ts`)
  and answers `501 Not Implemented` until the LLM is wired in.
- **Qdrant search client:** `server/qdrant/` (`client.ts`, `helpers.ts`, `types.ts`), not called anywhere yet.
  - The collection is created by deployment (`qdrant-init`), never by this app. It holds one unnamed dense
    vector per chunk (384 numbers, cosine, `intfloat/multilingual-e5-small`) and the chunk data as payload
    (`document_id`, `title`, `page_start`, `page_end`, `section_title`, `section_path`, `chunk_index`,
    `chunk_id`, `text`; empty values are left out).
  - `document_id` is the Go ingester's UUIDv5 of the upload filename (`"document/" + basename`, OID namespace),
    the same on every chunk of a document and stable when the same filename is uploaded again. `section_path`
    is an array of strings (headings, top first). There is no payload index on `document_id` yet: filters work,
    just slower on large collections.
  - Client methods take ready data: the caller embeds the query with the same model and the `"query: "` prefix.
    Each method checks its input, sends one query and returns the hits; conversions live in `helpers.ts`.
  - `semanticSearch` and `keywordFilteredSearch` work today. Keyword filtering needs the full-text index:
    call `ensureTextIndex()` once. `hybridSearch` (dense + sparse/BM25, RRF fusion) only works after step 2 adds
    sparse vectors to the collection. It is built step by step with the user; don't
  go beyond the step they asked for.

See `README.md` for the overview.

## Stack and commands

- Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS 4, ESLint
- Chat: Vercel AI SDK (`ai`, `@ai-sdk/react` `useChat`); answers rendered with `react-markdown` + `remark-gfm`
- Tests: Vitest + Testing Library + jsdom (`vitest.config.mts`, `vitest.setup.ts`)
- Package manager: **Yarn 1**. Use `yarn`, not `npm`/`pnpm`, and commit only `yarn.lock`.
- `yarn dev` runs the dev server, `yarn build` the production build, `yarn lint` ESLint,
  `yarn test` the unit tests once, `yarn test:watch` the tests on every change.

## Next.js version

The installed Next.js may be newer than what you know: APIs, conventions and file structure can differ.
Before writing Next.js code, read the matching guide in `node_modules/next/dist/docs/` and follow its
deprecation notices. The same applies to the AI SDK: check the types in `node_modules/ai/dist/` and the docs
in `node_modules/ai/docs/` instead of relying on memory.

## Layout and conventions

- There is no `src/` folder: `app/` lives at the repo root (create-next-app default). Don't add `src/app/`,
  because Next.js ignores it while `app/` exists.
- Import alias: `@/*` maps to the repo root.
- Code lives in three folders, grouped by feature inside (`chat/`), plus `app/` for routing:

  | Folder | Side | What goes there |
  | --- | --- | --- |
  | `app/` | routing | Pages, layouts and Route Handlers (`app/api/**/route.ts`). Keep them thin: a page renders `ui/`, a route calls `server/`. |
  | `ui/` | frontend | React components and browser-only code (e.g. `ui/chat/`). |
  | `server/` | backend | Everything behind the API: later config/env, logger, LLM client, embeddings, Qdrant, retrieval, prompts. |
  | `shared/` | both | Pure code both sides use: types, zod schemas, small helpers. No React, Next.js or side-specific imports. |

- **Import boundaries, enforced by ESLint** (`import/no-restricted-paths` and `no-restricted-imports` in
  `eslint.config.mjs`; `yarn lint` fails on a violation):
  - `ui/` and app pages/layouts never import `server/`: the frontend reaches the backend over HTTP (`/api/...`).
  - `server/` and `app/api/` never import `ui/`.
  - Of the project folders, `shared/` imports only `shared/`. Of npm packages, it may use ones that run on both
    sides (e.g. `ai`, `zod`), but never `react`, `next`, `server-only` or `client-only`.
  - Backend packages (`@qdrant/*`, `@huggingface/*`, `pino`, `pino-*`, `@next/env`, `dotenv`, `envalid`,
    `@ai-sdk/openai-compatible`)
    may be imported only in `server/` and `app/api/`, never in `ui/`, pages/layouts or `shared/`. When you
    install another backend-only package, add it to `SERVER_PACKAGES` in `eslint.config.mjs`.
  - Code both sides need goes in `shared/`. Never silence these rules with `eslint-disable`.
- Every file in `server/` starts with `import "server-only"`. If server code ever reaches the browser bundle,
  `next build` fails. (In tests, `vitest.config.mts` maps `server-only` to an empty module.)
- Server Components are the default. Add `"use client"` only to components that need hooks, browser APIs or
  event handlers.
- Stream LLM responses instead of buffering them, and always return the sources used.
- Secrets (API keys, DB URLs) come from environment variables (`.env.local`, git-ignored). Never hardcode
  or commit them.
- Configuration: read environment variables **only** in `server/config/env.ts`; everything else calls
  `getConfig()` from there. It loads `.env.local` then `.env` with `dotenv` (never overwriting variables that
  are already set) and checks them with `envalid`. To add a variable, add an envalid validator (with a `desc`)
  to `specs` and the field to the `Config` result in that file, and add it to `.env.example` (committed
  template with safe example values, never real secrets). Errors name a bad variable and say whether it is
  missing or invalid, but never print its value; don't use envalid's default reporter (it exits the process
  and prints values).

### Chat frontend

- `ui/chat/Chat.tsx` owns the conversation through `useChat({ transport })`. Child components are
  presentational: data goes down as props, events come up as callbacks (`onSend`, `onStop`).
- The transport is the only connection to the server. To connect the backend, replace `new MockChatTransport()`
  with `new DefaultChatTransport({ api: "/api/chat" })` in `Chat.tsx`. No other UI change should be needed.
- Keep accessible names on interactive and landmark elements (`aria-label`, roles such as `log`, `status`,
  `alert`). Tests and screen readers rely on them.

### Rendering answers safely

LLM answers can contain text the app doesn't control (for example from retrieved documents). In
`ui/chat/Markdown.tsx`:

- Never render raw HTML from an answer. Don't add `rehype-raw` without a sanitizer.
- Never load images or other resources automatically. Images are shown as links the user can choose to open,
  because an image URL can leak conversation data to another server without any click.
- Links open in a new tab with `rel="noopener noreferrer"`. Keep react-markdown's default URL cleaning, which
  removes `javascript:` and `data:` URLs.

### Comments

The user is learning frontend development from this code. Every file, including test files, starts with a
header comment saying what it is and why it exists. Comment important lines to explain *why*, not only *what*.

## Testing

- Tests live next to the code: `Foo.tsx` + `Foo.test.tsx`.
- Server code (`server/`, `app/api/`) is tested in Node, not jsdom: start the test file with
  `// @vitest-environment node`. Route Handlers are tested by calling the exported function with a `Request`.
- Query the page the way a user would (role, accessible name, label, text), not by CSS classes.
- Write expected values out literally; never compute them with the code under test.
- No real timers or network in tests. Use a controlled transport (see `Chat.test.tsx`) or `delayMs: 0` on
  `MockChatTransport`.
- For a bug fix, first write a test that reproduces the bug and confirm it fails, then fix it.
- Follow the `unit-testing` skill (below) when writing or reviewing tests.

## Agent skills and reviews

Project skills live in `.claude/skills/` (local to this machine: `.claude/` is git-ignored):

- `unit-testing`: how to write, fix and review tests.
- `reviewer`: three-axis code review (standards, spec, correctness).
- `git-commit`, `git-branching`: commit messages and branch workflow.
- `multi-agent-herdr`: independent reviews by another agent in a visible Herdr pane. The configuration is in
  `.agent-workflow/agents.yml` (lead: `claude`, reviewer: `codex`). Run records go in `.agent-workflow/runs/`
  (git-ignored). An agent never reviews its own work.

## Workflow

- Run `yarn test`, `yarn lint` and `yarn build` before considering a change done.
- Commit or push only when asked, following the `git-commit` skill.
