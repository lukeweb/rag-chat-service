# rag-chat-service

A TypeScript chat backend for Retrieval-Augmented Generation (RAG). It embeds user queries locally,
retrieves the most relevant document chunks from a vector database and streams the LLM's answer
back to the client together with the sources it was based on.

> **Status:** early scaffold. The Next.js app is set up; the RAG pipeline is not implemented yet.

## How it works

1. **Embed:** the incoming question is turned into a vector by a local embedding model, so query
   text never leaves the service for this step.
2. **Retrieve:** the vector is used to query a vector database for the top-k matching document chunks.
3. **Generate:** the question and retrieved chunks are sent to an LLM as context.
4. **Stream:** the answer is streamed to the client token by token, followed by the list of sources
   (document, chunk, score) it was grounded in.

## Tech stack

- [Next.js](https://nextjs.org) 16 (App Router). Route Handlers in `app/` serve as the HTTP API.
- React 19, TypeScript (strict mode)
- Tailwind CSS 4
- ESLint
- Yarn 1 (package manager)

## Getting started

Requirements: Node.js 20+ and Yarn 1.

```bash
yarn install
yarn dev        # dev server on http://localhost:3000
```

Other scripts:

| Command           | What it does                                |
| ----------------- | ------------------------------------------- |
| `yarn build`      | Production build                            |
| `yarn start`      | Serve the production build                  |
| `yarn lint`       | Run ESLint                                  |
| `yarn test`       | Run the unit tests once (Vitest)            |
| `yarn test:watch` | Re-run the unit tests on every file change  |

## Project structure

```
app/              App Router: pages, layouts and (planned) API route handlers
components/       React UI components (e.g. `components/chat/`)
lib/              Framework-free logic shared by UI and (later) API
next.config.ts    Next.js configuration
tsconfig.json     TypeScript configuration (`@/*` maps to the project root)
```

### Why is there no `src/` folder?

`create-next-app` asks *"Would you like your code inside a `src/` directory?"*, and its recommended
default is **No**. This project was created with that default, so the `app/` router lives at the project
root, next to the config files. Both layouts are supported by Next.js and behave the same.

To switch to `src/` later:

1. Move `app/` (and any `lib/` or `components/` folders) to `src/`.
2. Change `paths` in `tsconfig.json` to `"@/*": ["./src/*"]`.
3. Keep `public/`, `.env*` files and config files at the root.

Don't keep both `app/` and `src/app/`. If both exist, Next.js ignores `src/app/`.

## License

[MIT](LICENSE)
