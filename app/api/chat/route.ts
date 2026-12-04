/**
 * POST /api/chat: the chat backend's endpoint. For now it is "empty": it exists but does no work yet.
 *
 * How a backend works in this project:
 * - There is no separate server project. Next.js serves both the pages and the API.
 * - A file named `route.ts` inside `app/` is a **Route Handler**: an HTTP endpoint. Its folder path is the
 *   URL, so this file (`app/api/chat/route.ts`) answers requests to `/api/chat`.
 * - The file exports one function per HTTP method it supports (`GET`, `POST`, `PUT`, …). Each function
 *   receives the standard Web `Request` and returns a `Response`. A method we don't export (e.g. `GET`
 *   here) gets `405 Method Not Allowed` from Next.js automatically.
 * - Route Handlers run only on the server, never in the browser. That's why the LLM API key and the
 *   Qdrant connection will live behind this endpoint later.
 * - The `api/` folder is a convention, not a rule: it keeps API URLs separate from page URLs.
 *
 * Why only POST: the chat page's `useChat` (with `DefaultChatTransport`) sends `POST /api/chat` with the
 * conversation in the JSON body.
 */

// What the client gets while the backend isn't built. Written once so the code and its test agree.
const NOT_IMPLEMENTED_BODY = { error: "The chat backend is not implemented yet." };

export async function POST(): Promise<Response> {
  // 501 Not Implemented is the honest answer: the URL exists, the work behind it doesn't yet.
  // A 200 with a made-up answer would hide that from the client.
  // `Response.json(...)` turns the object into JSON and sets `Content-Type: application/json`.
  return Response.json(NOT_IMPLEMENTED_BODY, { status: 501 });
}
