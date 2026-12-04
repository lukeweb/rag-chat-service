/**
 * ChatInput: the message box at the bottom of the chat.
 *
 * Behaves like other chat apps:
 *   - Enter sends, Shift+Enter adds a new line
 *   - the box grows with the text (up to a maximum height, then it scrolls)
 *   - Send is disabled while the box is empty
 *   - while an answer is being generated, Send turns into Stop
 *
 * It doesn't send anything itself. It calls `onSend(text)` / `onStop()` and lets the parent
 * (Chat, Part 5) decide what that means. This "data down, events up" pattern keeps components
 * reusable and easy to test.
 */
"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

/** The box stops growing at this height (in pixels) and scrolls instead. */
const MAX_HEIGHT_PX = 200;

type ChatInputProps = {
  /** Called with the trimmed text when the user sends a message. */
  onSend: (text: string) => void;
  /** Called when the user presses Stop while an answer is being generated. */
  onStop: () => void;
  /** True while the assistant is answering. Shows Stop instead of Send and blocks sending. */
  isBusy: boolean;
};

export function ChatInput({ onSend, onStop, isBusy }: ChatInputProps) {
  // A "controlled input": React state holds the text, and the textarea always shows that state.
  // Every keystroke calls `setText`, which re-renders the component with the new value.
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const canSend = text.trim() !== "" && !isBusy;

  // Auto-grow: after each change, shrink the box to "auto" and then set it exactly as tall as its
  // content (`scrollHeight`), but not taller than MAX_HEIGHT_PX.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [text]);

  function send() {
    if (!canSend) return;
    onSend(text.trim());
    setText("");
    // Keep the cursor in the box so the user can type the next message right away.
    textareaRef.current?.focus();
  }

  // Runs when the form is submitted (clicking Send). `preventDefault` stops the browser's
  // default behaviour of reloading the page on form submit.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // `isComposing` is true while typing with an input method (e.g. Chinese/Japanese), where Enter
    // confirms a character instead of meaning "send".
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault(); // don't insert a new line
      send();
    }
    // Shift+Enter falls through: the textarea inserts a new line as usual.
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl px-4 pb-4">
      <div className="flex items-end gap-2 rounded-3xl border border-zinc-300 bg-background p-2 shadow-sm focus-within:border-zinc-500 dark:border-zinc-700 dark:focus-within:border-zinc-400">
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          placeholder="Ask anything…"
          // There's no visible <label>, so give the box an accessible name.
          aria-label="Message"
          className="flex-1 resize-none bg-transparent px-3 py-2 outline-none placeholder:text-zinc-500"
        />

        {isBusy ? (
          // `type="button"` so clicking Stop doesn't submit the form.
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop generating"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background"
          >
            {/* A small square, the usual "stop" symbol. */}
            <span aria-hidden="true" className="size-3 rounded-sm bg-background" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background disabled:opacity-30"
          >
            <span aria-hidden="true">↑</span>
          </button>
        )}
      </div>
      <p className="mt-2 text-center text-xs text-zinc-500">
        Enter to send · Shift+Enter for a new line
      </p>
    </form>
  );
}
