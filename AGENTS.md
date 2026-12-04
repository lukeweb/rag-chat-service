# AGENTS.md

Guidance for AI coding agents working in this repository.

## Project

`rag-chat-service` is a TypeScript chat backend for Retrieval-Augmented Generation:
embed the query locally → retrieve chunks from a vector database → stream the LLM answer with sources.
It is at the scaffold stage: the Next.js app exists, and the RAG pipeline still has to be built.
See `README.md` for the overview.

## Stack and commands

- Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS 4, ESLint
- Package manager: **Yarn 1**. Use `yarn`, not `npm`/`pnpm`, and commit only `yarn.lock`.
- `yarn dev` runs the dev server, `yarn build` the production build, `yarn lint` ESLint.

## Next.js version

The installed Next.js may be newer than what you know: APIs, conventions and file structure can differ.
Before writing Next.js code, read the matching guide in `node_modules/next/dist/docs/` and follow its
deprecation notices.

## Layout and conventions

- There is no `src/` folder: `app/` lives at the repo root (create-next-app default). Don't add `src/app/`,
  because Next.js ignores it while `app/` exists.
- Import alias: `@/*` maps to the repo root.
- HTTP API endpoints go in Route Handlers (`app/**/route.ts`).
- Put RAG logic (embedding, vector store client, retrieval, LLM client, prompt building) in plain
  TypeScript modules outside `app/`, e.g. `lib/`, so the route handlers stay thin and testable.
- Stream LLM responses instead of buffering them, and always return the sources used.
- Secrets (API keys, DB URLs) come from environment variables (`.env.local`, git-ignored). Never hardcode
  or commit them.

## Workflow

- Run `yarn lint` and `yarn build` before considering a change done.
- Commit or push only when asked.
