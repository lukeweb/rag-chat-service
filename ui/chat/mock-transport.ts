/**
 * MockChatTransport: a stand-in for the backend that runs in the browser.
 *
 * How the chat talks to a server:
 *   `useChat()` (Part 5) owns the conversation, but it doesn't know *how* to reach the server. It asks
 *   a **transport**. The default transport POSTs the messages to `/api/chat` and reads the streamed
 *   answer back. The answer arrives as a series of small JSON objects called **chunks**:
 *
 *     { type: "start" }                         a new assistant message begins
 *     { type: "text-start", id }                a block of text begins
 *     { type: "text-delta", id, delta: "Hel" }  …more text (many of these)
 *     { type: "text-end", id }                  the text block is complete
 *     { type: "finish" }                        the message is complete
 *
 * We don't have a backend yet, so this class implements the same `ChatTransport` interface but
 * produces the chunks itself, one word at a time with a short pause, which looks like a real LLM
 * typing. When the backend exists, replace it with
 * `new DefaultChatTransport({ api: "/api/chat" })`. The UI won't notice the difference.
 */
import {
  generateId,
  type ChatTransport,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
import { getMessageText } from "@/shared/chat/get-message-text";

export type MockChatTransportOptions = {
  /** Pause between streamed words, in milliseconds. Tests set it to 0 to run instantly. */
  delayMs?: number;
};

export class MockChatTransport implements ChatTransport<UIMessage> {
  private readonly delayMs: number;

  constructor({ delayMs = 40 }: MockChatTransportOptions = {}) {
    this.delayMs = delayMs;
  }

  /**
   * Called by `useChat` whenever the user sends a message (or asks to regenerate an answer).
   * Receives the whole conversation, like a real server would, and returns a stream of chunks.
   */
  async sendMessages({
    messages,
    abortSignal,
  }: Parameters<ChatTransport<UIMessage>["sendMessages"]>[0]): Promise<
    ReadableStream<UIMessageChunk>
  > {
    // The question we "answer" is the most recent user message.
    const lastUserMessage = messages.findLast((message) => message.role === "user");
    const question = lastUserMessage ? getMessageText(lastUserMessage) : "";

    const chunks = createTextChunks(buildMockReply(question));
    return streamChunks(chunks, this.delayMs, abortSignal);
  }

  /**
   * Called to resume an answer that was interrupted (e.g. after a page reload). Our fake answers
   * live only in memory, so there is never anything to resume: `null` means "no active stream".
   */
  async reconnectToStream(): Promise<ReadableStream<UIMessageChunk> | null> {
    return null;
  }
}

/**
 * The placeholder answer. Written in markdown, like a real LLM answer, so the chat shows off its
 * formatting (Part 6). Exported so tests can compare against it.
 */
export function buildMockReply(question: string): string {
  // Prefix every line with "> " so a multi-line question stays inside the quote block.
  const quoted = question
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");

  return [
    "The backend isn't connected yet, so this is a **placeholder answer**.",
    "",
    "You wrote:",
    "",
    quoted,
    "",
    "Once the backend is connected, answers will come from your documents and can include:",
    "",
    "- lists like this one",
    "- `inline code` and code blocks",
    "- links and tables",
    "",
    "```ts",
    'const answer = await ask("What is RAG?");',
    "```",
  ].join("\n");
}

/**
 * Turn a full answer into the chunk sequence described at the top of this file.
 * The text is split into words, each keeping the whitespace after it, so joining all the
 * deltas gives back exactly the original text.
 */
export function createTextChunks(text: string): UIMessageChunk[] {
  // One id ties the text-start / text-delta / text-end chunks of this text block together.
  const id = generateId();
  const words = text.match(/\S+\s*/g) ?? [];

  return [
    { type: "start" },
    { type: "text-start", id },
    ...words.map((word): UIMessageChunk => ({ type: "text-delta", id, delta: word })),
    { type: "text-end", id },
    { type: "finish" },
  ];
}

/**
 * Wrap an array of chunks in a ReadableStream that hands them out one by one with a pause in between.
 *
 * A ReadableStream is the browser's built-in "data arriving over time" object (it's also what
 * `fetch` gives you for a response body). Its `pull` function is called each time the reader
 * wants the next piece.
 *
 * If the user presses Stop, `useChat` fires `abortSignal`. We then close the stream early, so no
 * more words appear.
 */
function streamChunks(
  chunks: UIMessageChunk[],
  delayMs: number,
  abortSignal: AbortSignal | undefined,
): ReadableStream<UIMessageChunk> {
  let index = 0;

  return new ReadableStream<UIMessageChunk>({
    async pull(controller) {
      // Don't pause before the very first chunk: the answer should start right away.
      if (index > 0) {
        await wait(delayMs, abortSignal);
      }

      if (abortSignal?.aborted || index >= chunks.length) {
        controller.close();
        return;
      }

      controller.enqueue(chunks[index]);
      index += 1;
    },
  });
}

/** Sleep for `ms` milliseconds, but wake up immediately if the request is aborted. */
function wait(ms: number, abortSignal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve) => {
    if (abortSignal?.aborted) {
      resolve();
      return;
    }

    // Two ways to wake up; whichever happens first cleans up the other, so nothing is left behind:
    //   - the timer ends normally: stop listening for "abort" (otherwise one listener per word
    //     would pile up on the signal)
    //   - the request is aborted: cancel the timer
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      abortSignal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    abortSignal?.addEventListener("abort", onAbort, { once: true });
  });
}
