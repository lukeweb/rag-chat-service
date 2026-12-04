/**
 * Tests for MessageBubble: how one user or assistant message is shown.
 *
 * Each test renders the component with a hand-made message and finds it the way a screen reader
 * would: by its role ("article") and accessible name ("Your message" / "Assistant message").
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { UIMessage } from "ai";
import { MessageBubble } from "./MessageBubble";

function message(role: UIMessage["role"], text: string): UIMessage {
  return { id: "m1", role, parts: [{ type: "text", text }] };
}

describe("MessageBubble", () => {
  it("shows a user message as 'Your message' with its text", () => {
    render(<MessageBubble message={message("user", "What is RAG?")} />);

    expect(screen.getByRole("article", { name: "Your message" })).toHaveTextContent("What is RAG?");
  });

  it("shows an assistant message as 'Assistant message' with its text", () => {
    render(<MessageBubble message={message("assistant", "RAG means…")} />);

    expect(screen.getByRole("article", { name: "Assistant message" })).toHaveTextContent(
      "RAG means…",
    );
  });

  it("keeps the line breaks the user typed", () => {
    render(<MessageBubble message={message("user", "line one\nline two")} />);

    // Testing Library normalizes whitespace by default; turn that off to see the raw text.
    expect(
      screen.getByText("line one\nline two", { normalizer: (text) => text }),
    ).toBeInTheDocument();
  });
});
