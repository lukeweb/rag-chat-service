/**
 * Tests for MessageList (the scrolling conversation) and its helper isWaitingForAnswer.
 *
 * - `rerender` simulates new props arriving, like a new streamed word from useChat.
 * - `scrollIntoView` is a mock from vitest.setup.ts, so we can check *whether* we scrolled.
 * - jsdom has no layout, so the "user scrolled up" test fakes the scroll sizes by hand.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { UIMessage } from "ai";
import { MessageList, isWaitingForAnswer } from "./MessageList";

let nextId = 0;
function message(role: UIMessage["role"], text: string): UIMessage {
  nextId += 1;
  return { id: `m${nextId}`, role, parts: text ? [{ type: "text", text }] : [] };
}

describe("MessageList", () => {
  it("shows the welcome screen when there are no messages", () => {
    render(<MessageList messages={[]} status="ready" />);

    expect(screen.getByRole("heading", { name: "How can I help?" })).toBeInTheDocument();
  });

  it("shows every message in order and hides the welcome screen", () => {
    render(
      <MessageList
        messages={[message("user", "Hi"), message("assistant", "Hello!"), message("user", "Bye")]}
        status="ready"
      />,
    );

    const articles = screen.getAllByRole("article");
    expect(articles).toHaveLength(3);
    expect(articles[0]).toHaveAccessibleName("Your message");
    expect(articles[0]).toHaveTextContent("Hi");
    expect(articles[1]).toHaveAccessibleName("Assistant message");
    expect(articles[1]).toHaveTextContent("Hello!");
    expect(articles[2]).toHaveTextContent("Bye");
    expect(screen.queryByRole("heading", { name: "How can I help?" })).not.toBeInTheDocument();
  });

  it("shows the thinking indicator while waiting for an answer", () => {
    render(<MessageList messages={[message("user", "Hi")]} status="submitted" />);

    expect(screen.getByRole("status", { name: "Assistant is thinking" })).toBeInTheDocument();
  });

  it("hides the thinking indicator once the answer is done", () => {
    render(
      <MessageList messages={[message("user", "Hi"), message("assistant", "Hello")]} status="ready" />,
    );

    // `queryBy…` returns null instead of throwing, which is how you check that something is NOT there.
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("scrolls to the bottom when a new message arrives", () => {
    const { rerender } = render(<MessageList messages={[message("user", "Hi")]} status="ready" />);
    const scroll = vi.mocked(Element.prototype.scrollIntoView);
    scroll.mockClear();

    rerender(
      <MessageList messages={[message("user", "Hi"), message("assistant", "Hello")]} status="ready" />,
    );

    expect(scroll).toHaveBeenCalled();
  });

  it("doesn't pull the user down while they read earlier messages, but does when they send", () => {
    const question = message("user", "Hi");
    const { rerender } = render(<MessageList messages={[question]} status="submitted" />);
    const log = screen.getByRole("log", { name: "Conversation" });
    const scroll = vi.mocked(Element.prototype.scrollIntoView);

    // jsdom has no layout, so fake the sizes: 1000px of content, 300px visible, scrolled to the top
    // (700px away from the bottom), as if the user scrolled up to reread something.
    Object.defineProperties(log, {
      scrollHeight: { value: 1000, configurable: true },
      clientHeight: { value: 300, configurable: true },
      scrollTop: { value: 0, configurable: true, writable: true },
    });
    fireEvent.scroll(log);
    scroll.mockClear();

    // A new streamed word arrives: no automatic scrolling.
    const partialAnswer = message("assistant", "Hel");
    rerender(<MessageList messages={[question, partialAnswer]} status="streaming" />);
    expect(scroll).not.toHaveBeenCalled();

    // The user sends a new question: scroll down to show it.
    rerender(
      <MessageList messages={[question, partialAnswer, message("user", "Next?")]} status="submitted" />,
    );
    expect(scroll).toHaveBeenCalled();
  });

  it("marks the conversation busy while an answer streams, so screen readers wait for it", () => {
    const { rerender } = render(
      <MessageList messages={[message("user", "Hi"), message("assistant", "Hel")]} status="streaming" />,
    );
    expect(screen.getByRole("log")).toHaveAttribute("aria-busy", "true");

    rerender(
      <MessageList messages={[message("user", "Hi"), message("assistant", "Hello")]} status="ready" />,
    );
    expect(screen.getByRole("log")).toHaveAttribute("aria-busy", "false");
  });
});

describe("isWaitingForAnswer", () => {
  const question = message("user", "Hi");

  it("is true right after sending (status 'submitted')", () => {
    expect(isWaitingForAnswer([question], "submitted")).toBe(true);
  });

  it("is true while streaming if the assistant has no text yet", () => {
    expect(isWaitingForAnswer([question, message("assistant", "")], "streaming")).toBe(true);
  });

  it("is false once the assistant's text is streaming in", () => {
    expect(isWaitingForAnswer([question, message("assistant", "Hel")], "streaming")).toBe(false);
  });

  it("is false when the chat is idle or failed", () => {
    expect(isWaitingForAnswer([question], "ready")).toBe(false);
    expect(isWaitingForAnswer([question], "error")).toBe(false);
  });
});
