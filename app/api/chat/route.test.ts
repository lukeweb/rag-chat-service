// @vitest-environment node
// ^ This is server code, so it runs in plain Node.js instead of the fake browser (jsdom) the
//   component tests use. Node has the real `Request` and `Response` that Next.js passes to handlers.

/**
 * Tests for the POST /api/chat Route Handler.
 *
 * A Route Handler is just an exported function, so we call it directly. No server has to run:
 * we hand it a `Request` and check the `Response` it gives back (status code and JSON body).
 */
import { describe, expect, it } from "vitest";
import { POST } from "./route";

describe("POST /api/chat", () => {
  it("answers 501 Not Implemented with a JSON error while the backend isn't built", async () => {
    const response = await POST(
      new Request("http://localhost/api/chat", { method: "POST", body: "{}" }),
    );

    expect(response.status).toBe(501);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ error: "The chat backend is not implemented yet." });
  });
});
