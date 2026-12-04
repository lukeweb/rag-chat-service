# AGENTS.md

Guidance for AI coding agents working in this repository.

## Project

`rag-chat-service` is a TypeScript chat service for Retrieval-Augmented Generation:
embed the query locally → retrieve chunks from a vector database → stream the LLM answer with sources.

Current state:

- **Frontend:** a working chat page (`app/page.tsx` → `components/chat/`), similar to other LLM chat apps.
- **Backend:** not built yet. The chat talks to `MockChatTransport` (`lib/chat/mock-transport.ts`), an
  in-browser stand-in that streams a placeholder answer. Don't build backend code unless the user asks for it.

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
- `app/`: routes, layouts and (later) Route Handlers (`app/**/route.ts`) for HTTP API endpoints.
- `components/`: React UI components, grouped by feature (`components/chat/`).
- `lib/`: plain TypeScript logic with no React or Next.js dependency (`lib/chat/`, and later the RAG pipeline:
  embedding, vector store client, retrieval, LLM client, prompt building), so it stays easy to test and the
  route handlers stay thin.
- Server Components are the default. Add `"use client"` only to components that need hooks, browser APIs or
  event handlers.
- Stream LLM responses instead of buffering them, and always return the sources used.
- Secrets (API keys, DB URLs) come from environment variables (`.env.local`, git-ignored). Never hardcode
  or commit them.

### Chat frontend

- `components/chat/Chat.tsx` owns the conversation through `useChat({ transport })`. Child components are
  presentational: data goes down as props, events come up as callbacks (`onSend`, `onStop`).
- The transport is the only connection to the server. To connect the backend, replace `new MockChatTransport()`
  with `new DefaultChatTransport({ api: "/api/chat" })` in `Chat.tsx`. No other UI change should be needed.
- Keep accessible names on interactive and landmark elements (`aria-label`, roles such as `log`, `status`,
  `alert`). Tests and screen readers rely on them.

### Rendering answers safely

LLM answers can contain text the app doesn't control (for example from retrieved documents). In
`components/chat/Markdown.tsx`:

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
