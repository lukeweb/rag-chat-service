/**
 * Tests for MockChatTransport, the in-browser stand-in for the backend.
 *
 * No React here: we call the transport directly, the way `useChat` does, and read the returned
 * stream chunk by chunk. `delayMs: 0` makes the fake "typing" instant so the tests stay fast.
 */
import { describe, expect, it, vi } from "vitest";
import type { UIMessage, UIMessageChunk } from "ai";
import { MockChatTransport, buildMockReply, createTextChunks } from "./mock-transport";

/** Build a user message the way `useChat` would. */
function userMessage(text: string): UIMessage {
  return { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text }] };
}

/** Read a whole stream into an array, the way `useChat` reads it piece by piece. */
async function readAll(stream: ReadableStream<UIMessageChunk>): Promise<UIMessageChunk[]> {
  const chunks: UIMessageChunk[] = [];
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return chunks;
    chunks.push(value);
  }
}

/** Join all text-delta chunks back into the full answer text. */
function textOf(chunks: UIMessageChunk[]): string {
  return chunks.map((chunk) => (chunk.type === "text-delta" ? chunk.delta : "")).join("");
}

/** The arguments `useChat` passes to `sendMessages`. */
function sendOptions(messages: UIMessage[], abortSignal?: AbortSignal) {
  return {
    trigger: "submit-message" as const,
    chatId: "test-chat",
    messageId: undefined,
    messages,
    abortSignal,
  };
}

describe("createTextChunks", () => {
  it("wraps the text in start / text-start / … / text-end / finish", () => {
    const chunks = createTextChunks("Hi there");
    const types = chunks.map((chunk) => chunk.type);

    expect(types).toEqual(["start", "text-start", "text-delta", "text-delta", "text-end", "finish"]);
  });

  it("splits into words whose deltas join back into the exact original text", () => {
    const text = "Line one.\n\nLine  two!";

    expect(textOf(createTextChunks(text))).toBe(text);
  });

  it("uses one shared id for every chunk of the text block", () => {
    const ids = new Set(
      createTextChunks("a b c")
        .filter((chunk) => "id" in chunk)
        .map((chunk) => (chunk as { id: string }).id),
    );

    expect(ids.size).toBe(1);
  });
});

/**
 * The full placeholder answer for the question "What is RAG?", written out by hand.
 * Expected values are literal on purpose: if they were built by calling `buildMockReply()` (the
 * code under test), a bug in it would change both sides and the test would still pass.
 */
const EXPECTED_REPLY_FOR_WHAT_IS_RAG = `The backend isn't connected yet, so this is a **placeholder answer**.

You wrote:

> What is RAG?

Once the backend is connected, answers will come from your documents and can include:

- lists like this one
- \`inline code\` and code blocks
- links and tables

\`\`\`ts
const answer = await ask("What is RAG?");
\`\`\``;

describe("buildMockReply", () => {
  it("quotes the question inside a markdown answer", () => {
    expect(buildMockReply("What is RAG?")).toBe(EXPECTED_REPLY_FOR_WHAT_IS_RAG);
  });

  it("keeps every line of a multi-line question inside the quote block", () => {
    expect(buildMockReply("line one\nline two")).toContain("> line one\n> line two\n");
  });
});

describe("MockChatTransport", () => {
  it("streams a placeholder answer that quotes the latest user message", async () => {
    const transport = new MockChatTransport({ delayMs: 0 });
    const history = [userMessage("first question"), userMessage("What is RAG?")];

    const chunks = await readAll(await transport.sendMessages(sendOptions(history)));

    expect(textOf(chunks)).toBe(EXPECTED_REPLY_FOR_WHAT_IS_RAG);
    expect(textOf(chunks)).not.toContain("first question");
    expect(chunks.at(-1)).toEqual({ type: "finish" });
  });

  it("stops streaming as soon as the request is aborted (the Stop button)", async () => {
    const transport = new MockChatTransport({ delayMs: 5 });
    const controller = new AbortController();
    const stream = await transport.sendMessages(
      sendOptions([userMessage("hello")], controller.signal),
    );
    const reader = stream.getReader();

    // Read the first chunk, then press "Stop".
    await reader.read();
    controller.abort();

    // The stream ends right away: no more words, and no "finish" chunk.
    const rest: UIMessageChunk[] = [];
    for (let result = await reader.read(); !result.done; result = await reader.read()) {
      rest.push(result.value);
    }
    expect(rest.length).toBeLessThanOrEqual(1);
    expect(rest.some((chunk) => chunk.type === "finish")).toBe(false);
  });

  it("leaves no abort listeners behind once the answer has finished", async () => {
    // Every pause between words listens for "abort". When a pause ends normally, its listener must
    // be removed again, otherwise one listener per word piles up on the request's signal.
    const transport = new MockChatTransport({ delayMs: 0 });
    const signal = new AbortController().signal;
    const added = vi.spyOn(signal, "addEventListener");
    const removed = vi.spyOn(signal, "removeEventListener");

    await readAll(await transport.sendMessages(sendOptions([userMessage("hello")], signal)));

    expect(added.mock.calls.length).toBeGreaterThan(0);
    const stillAttached = added.mock.calls.filter(
      ([, listener]) => !removed.mock.calls.some(([, removedListener]) => removedListener === listener),
    );
    expect(stillAttached).toEqual([]);
  });

  it("has nothing to resume after a reload", async () => {
    const transport = new MockChatTransport();

    await expect(transport.reconnectToStream()).resolves.toBeNull();
  });
});
