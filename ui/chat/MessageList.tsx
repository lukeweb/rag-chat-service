/**
 * MessageList: the scrolling area with the whole conversation.
 *
 * It shows one of three things:
 *   1. no messages yet: a welcome screen ("How can I help?")
 *   2. messages: one MessageBubble per message
 *   3. a "thinking" indicator while we wait for the first word of an answer
 *
 * It also scrolls to the newest message whenever the conversation changes.
 */
"use client";
// ^ This component uses `useEffect` and `useRef`, which run in the browser, so it must be a
//   Client Component. Server Components can't use hooks.

import { useEffect, useRef } from "react";
import type { ChatStatus, UIMessage } from "ai";
import { getMessageText } from "@/shared/chat/get-message-text";
import { AssistantAvatar, MessageBubble } from "./MessageBubble";

type MessageListProps = {
  messages: UIMessage[];
  /** From useChat: "submitted" (sent, waiting), "streaming" (answer arriving), "ready" or "error". */
  status: ChatStatus;
};

/** How close (in pixels) to the bottom still counts as "at the bottom". */
const NEAR_BOTTOM_PX = 80;

export function MessageList({ messages, status }: MessageListProps) {
  // `useRef` gives us a box that holds a value across re-renders. Changing a ref does NOT
  // re-render the component. Here we use three of them:
  //   - bottomRef: the real DOM element of an invisible marker at the very bottom of the list
  //   - scrollAreaRef: the scrolling container itself (to measure the scroll position)
  //   - stickToBottomRef: true/false: is the user following the conversation at the bottom?
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);

  // When the user scrolls, remember whether they are (near) the bottom. If they scrolled up to
  // reread something, we must not yank them back down on every streamed word.
  function handleScroll() {
    const area = scrollAreaRef.current;
    if (!area) return;
    const distanceFromBottom = area.scrollHeight - area.scrollTop - area.clientHeight;
    stickToBottomRef.current = distanceFromBottom < NEAR_BOTTOM_PX;
  }

  // `useEffect` runs *after* React has updated the page. The array at the end lists the values it
  // depends on: whenever `messages` or `status` change (new message, new streamed word), we may
  // scroll the bottom marker into view to keep the newest text visible:
  //   - always right after the user sends a message (they expect to see their question + answer)
  //   - otherwise only if they were already following along at the bottom
  useEffect(() => {
    const userJustSent = messages.at(-1)?.role === "user";
    if (userJustSent) stickToBottomRef.current = true;
    if (stickToBottomRef.current) {
      bottomRef.current?.scrollIntoView({ block: "end" });
    }
  }, [messages, status]);

  const showThinking = isWaitingForAnswer(messages, status);

  return (
    // `flex-1 overflow-y-auto`: take all space left between the header and the input box, and
    // scroll inside it (the rest of the page stays still).
    // `role="log"` + `aria-live` tells screen readers this region gets new messages over time.
    // `aria-busy` while streaming asks them to wait and read the answer once it's complete,
    // instead of announcing every half-written fragment.
    <div
      ref={scrollAreaRef}
      onScroll={handleScroll}
      role="log"
      aria-live="polite"
      aria-busy={status === "streaming"}
      aria-label="Conversation"
      className="flex-1 overflow-y-auto"
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
        {messages.length === 0 ? (
          <EmptyState />
        ) : (
          // Rendering a list: map each item to an element. React needs a stable, unique `key` per
          // item to know which element is which when the list changes. The message id is perfect.
          messages.map((message) => <MessageBubble key={message.id} message={message} />)
        )}

        {showThinking && <ThinkingIndicator />}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}

/**
 * Should we show the "thinking" dots?
 *  - "submitted": the question was sent but nothing came back yet, so yes.
 *  - "streaming" but the assistant hasn't produced any text yet (the answer started with
 *    non-text parts), so still yes.
 *  - otherwise, no: the text itself shows that the assistant is answering.
 *
 * Kept as a separate, exported function: it's plain logic, so it's easy to unit test.
 */
export function isWaitingForAnswer(messages: UIMessage[], status: ChatStatus): boolean {
  if (status === "submitted") return true;
  if (status !== "streaming") return false;

  const last = messages.at(-1);
  return last?.role !== "assistant" || getMessageText(last) === "";
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-2 pt-[20vh] text-center">
      <h2 className="text-3xl font-semibold">How can I help?</h2>
      <p className="text-zinc-500">Ask a question about your documents.</p>
    </div>
  );
}

function ThinkingIndicator() {
  return (
    // `role="status"` is announced politely by screen readers; the visible dots are decorative.
    <div role="status" aria-label="Assistant is thinking" className="flex items-center gap-3">
      <AssistantAvatar />
      <div aria-hidden="true" className="flex gap-1">
        {/* Three dots that pulse one after another (staggered with animation-delay). */}
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="size-2 animate-pulse rounded-full bg-zinc-400"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  );
}
