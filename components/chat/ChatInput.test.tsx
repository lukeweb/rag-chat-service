/**
 * Tests for ChatInput.
 *
 * `user-event` simulates a real person: `user.type(box, "hi{Enter}")` presses each key in turn,
 * firing the same keydown / input / keyup events a browser would. `vi.fn()` creates a "spy"
 * function that records how it was called, so we can check what the component reported.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChatInput } from "./ChatInput";

function setup({ isBusy = false } = {}) {
  const onSend = vi.fn();
  const onStop = vi.fn();
  const user = userEvent.setup();
  render(<ChatInput onSend={onSend} onStop={onStop} isBusy={isBusy} />);
  const box = screen.getByRole("textbox", { name: "Message" });
  return { onSend, onStop, user, box };
}

describe("ChatInput", () => {
  it("sends the trimmed text on Enter, then clears the box and keeps focus", async () => {
    const { onSend, user, box } = setup();

    await user.type(box, "  What is RAG?  {Enter}");

    expect(onSend).toHaveBeenCalledExactlyOnceWith("What is RAG?");
    expect(box).toHaveValue("");
    expect(box).toHaveFocus();
  });

  it("adds a new line on Shift+Enter instead of sending", async () => {
    const { onSend, user, box } = setup();

    await user.type(box, "line one{Shift>}{Enter}{/Shift}line two");

    expect(onSend).not.toHaveBeenCalled();
    expect(box).toHaveValue("line one\nline two");
  });

  it("sends when the Send button is clicked", async () => {
    const { onSend, user, box } = setup();

    await user.type(box, "Hello");
    await user.click(screen.getByRole("button", { name: "Send message" }));

    expect(onSend).toHaveBeenCalledExactlyOnceWith("Hello");
  });

  it("does not send an empty or whitespace-only message", async () => {
    const { onSend, user, box } = setup();
    const sendButton = screen.getByRole("button", { name: "Send message" });

    expect(sendButton).toBeDisabled();
    await user.type(box, "   {Enter}");

    expect(onSend).not.toHaveBeenCalled();
    expect(sendButton).toBeDisabled();
  });

  it("shows Stop instead of Send while busy, and Stop calls onStop", async () => {
    const { onStop, user } = setup({ isBusy: true });

    expect(screen.queryByRole("button", { name: "Send message" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stop generating" }));

    expect(onStop).toHaveBeenCalledOnce();
  });

  it("lets the user type while busy, but Enter doesn't send until the answer is done", async () => {
    const { onSend, user, box } = setup({ isBusy: true });

    await user.type(box, "next question{Enter}");

    expect(onSend).not.toHaveBeenCalled();
    expect(box).toHaveValue("next question");
  });
});
