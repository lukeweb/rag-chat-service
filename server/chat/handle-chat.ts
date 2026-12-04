/**
 * handleChatRequest: what the chat backend does for `POST /api/chat`.
 *
 * Why this lives in `server/` and not in `app/api/chat/route.ts`: the route file only connects a URL to
 * this function. Keeping the real work here means all backend code sits in one folder, separate from the
 * UI, and can be tested without Next.js routing. Later this is where the steps of answering go:
 * check the request → find relevant document chunks → ask the LLM → stream the answer with sources.
 *
 * For now the backend isn't built, so it answers 501 Not Implemented.
 */

// Marks this file as server-only. If any code that runs in the browser imports it (even indirectly),
// `next build` fails. That keeps backend code, and later API keys, out of the browser bundle.
// Every file in `server/` starts with this line.
import "server-only";

// What the client gets while the backend isn't built.
const NOT_IMPLEMENTED_BODY = { error: "The chat backend is not implemented yet." };

// `_request` isn't read yet. Part 2 (input validation) will read the conversation from it. The `_`
// prefix tells readers (and ESLint) that it's unused on purpose.
export async function handleChatRequest(_request: Request): Promise<Response> {
  // 501 Not Implemented is the honest answer: the URL exists, the work behind it doesn't yet.
  // A 200 with a made-up answer would hide that from the client.
  // `Response.json(...)` turns the object into JSON and sets `Content-Type: application/json`.
  return Response.json(NOT_IMPLEMENTED_BODY, { status: 501 });
}
