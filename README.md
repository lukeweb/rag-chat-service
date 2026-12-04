# rag-chat-service

A TypeScript chat backend for Retrieval-Augmented Generation (RAG). It embeds user queries locally,
retrieves the most relevant document chunks from a vector database and streams the LLM's answer
back to the client together with the sources it was based on.

> **Status:** early stage. The chat page works against an in-browser stand-in; the backend endpoint
> `POST /api/chat` exists but returns `501 Not Implemented` until the RAG pipeline is built.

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
cp .env.example .env.local   # then adjust the values in .env.local
yarn dev                     # dev server on http://localhost:3000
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
app/              Routing only: pages, layouts and API Route Handlers (`app/api/chat/route.ts`)
ui/               Frontend: React components and browser code (e.g. `ui/chat/`)
server/           Backend: everything behind the API (e.g. `server/chat/`)
shared/           Pure code used by both sides (types, schemas, small helpers)
next.config.ts    Next.js configuration
tsconfig.json     TypeScript configuration (`@/*` maps to the project root)
```

Frontend and backend code don't import each other: the UI reaches the backend over HTTP (`/api/...`), and
code both need lives in `shared/`. ESLint enforces this (`yarn lint`), and every `server/` file starts with
`import "server-only"`, so `next build` fails if backend code would end up in the browser.

### Configuration

Settings come from environment variables. `.env.example` lists them all with example values; your own
values go in `.env.local` (git-ignored). The backend reads them only through `server/config/env.ts`: on first
use it loads `.env.local` and `.env` with [dotenv](https://github.com/motdotla/dotenv) (variables already set in
the real environment win) and checks them with [envalid](https://github.com/af/envalid), reporting every
missing or invalid variable by name.

| Variable            | What it is                                      | Example     |
| ------------------- | ----------------------------------------------- | ----------- |
| `QDRANT_HOST`       | Host name of the Qdrant server                  | `localhost` |
| `QDRANT_PORT`       | Qdrant's REST port (not the gRPC port 6334)     | `6333`      |
| `QDRANT_COLLECTION` | Collection that holds the document chunks       | `documents` |

### Search (Qdrant)

`server/qdrant/client.ts` searches the Qdrant collection that the separate ingesting app fills. Today it
supports semantic search (also across languages), filters on chunk data (document, section, pages, chunk) and
keyword filtering on the chunk text. The document filter uses the `document_id` the ingesting app stores on
every chunk (a UUID made from the uploaded file's name). Hybrid search with keyword ranking is written, but needs sparse vectors in
the collection first (step 2). The client isn't connected to the chat endpoint yet.

### Why is there no `src/` folder?

`create-next-app` asks *"Would you like your code inside a `src/` directory?"*, and its recommended
default is **No**. This project was created with that default, so the `app/` router lives at the project
root, next to the config files. Both layouts are supported by Next.js and behave the same.

To switch to `src/` later:

1. Move `app/`, `ui/`, `server/` and `shared/` to `src/`.
   Also update the paths in the import rules in `eslint.config.mjs`.
2. Change `paths` in `tsconfig.json` to `"@/*": ["./src/*"]`.
3. Keep `public/`, `.env*` files and config files at the root.

Don't keep both `app/` and `src/app/`. If both exist, Next.js ignores `src/app/`.

## License

[MIT](LICENSE)
