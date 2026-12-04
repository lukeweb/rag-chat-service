/**
 * Chat: the whole chat window. It connects everything from Parts 2–4.
 *
 *   ┌──────────────────────────────┐
 *   │ header: title + New chat     │
 *   ├──────────────────────────────┤
 *   │ MessageList (scrolls)        │  ← messages + status from useChat
 *   │ error banner (only on error) │
 *   ├──────────────────────────────┤
 *   │ ChatInput                    │  → onSend / onStop call useChat's actions
 *   └──────────────────────────────┘
 *
 * `useChat` (from the AI SDK) is the "brain": it stores the messages, sends them through the
 * transport, reads the streamed chunks, and updates `messages` and `status` as words arrive.
 * Every update re-renders this component, so the screen always matches the chat state.
 */
"use client";
// ^ Hooks (useChat, useState) and click handlers only work in the browser, so this is a Client
//   Component. The page (a Server Component) can still render it: Next.js sends the HTML first and
//   then "hydrates" it, which means attaching this interactive code in the browser.

import { useState } from "react";
import { useChat } from "@ai-sdk/react";
import type { ChatTransport, UIMessage } from "ai";
import { MockChatTransport } from "@/lib/chat/mock-transport";
import { ChatInput } from "./ChatInput";
import { MessageList } from "./MessageList";

type ChatProps = {
  /**
   * How messages reach the "server". Defaults to the in-browser MockChatTransport (no backend yet).
   * Tests pass their own (instant or failing) transport. That's why it's a prop and not hard-coded.
   * When the backend exists, the default becomes `new DefaultChatTransport({ api: "/api/chat" })`.
   */
  transport?: ChatTransport<UIMessage>;
};

export function Chat({ transport: transportProp }: ChatProps) {
  // Create the transport only once. The function passed to `useState` runs on the first render
  // only, so we don't build a new MockChatTransport on every re-render (and every streamed word
  // causes a re-render).
  const [transport] = useState(() => transportProp ?? new MockChatTransport());

  const { messages, status, error, sendMessage, stop, regenerate, setMessages, clearError } =
    useChat({ transport });

  // "submitted" = sent and waiting for the first chunk; "streaming" = answer is arriving.
  const isBusy = status === "submitted" || status === "streaming";

  function startNewChat() {
    void stop(); // in case an answer is still streaming
    clearError();
    setMessages([]);
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <h1 className="text-lg font-semibold">RAG Chat</h1>
        <button
          type="button"
          onClick={startNewChat}
          disabled={messages.length === 0}
          className="rounded-full border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          New chat
        </button>
      </header>

      <MessageList messages={messages} status={status} />

      {error && (
        // `role="alert"`: screen readers announce this immediately.
        <div
          role="alert"
          className="mx-auto mb-3 flex w-full max-w-3xl items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          <span>Something went wrong. Please try again.</span>
          {/* `regenerate()` re-sends the conversation to get a new answer to the last question. */}
          <button type="button" onClick={() => void regenerate()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {/* `sendMessage` returns a Promise; `void` says "we deliberately don't wait for it here".
          Progress and errors show up through `status` and `error` instead. */}
      <ChatInput onSend={(text) => void sendMessage({ text })} onStop={() => void stop()} isBusy={isBusy} />
    </div>
  );
}
