/**
 * Integration tests for Chat: the real components and the real `useChat` working together.
 * Only the transport is swapped: an instant mock, or one that always fails.
 *
 * `findBy…` queries wait (up to 1 s by default) for something to appear. We need them because
 * the answer streams in asynchronously after sending.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ChatTransport, UIMessage } from "ai";
import { MockChatTransport } from "@/lib/chat/mock-transport";
import { Chat } from "./Chat";

async function sendQuestion(text: string) {
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox", { name: "Message" }), `${text}{Enter}`);
  return user;
}

describe("Chat", () => {
  it("shows the question, streams in the answer, and is ready for the next question", async () => {
    render(<Chat transport={new MockChatTransport({ delayMs: 0 })} />);

    await sendQuestion("What is RAG?");

    expect(screen.getByRole("article", { name: "Your message" })).toHaveTextContent("What is RAG?");
    // While streaming, the button is Stop. When it turns back into Send, the answer is complete.
    // (Checking the answer earlier would catch it half-written.)
    expect(await screen.findByRole("button", { name: "Send message" })).toBeInTheDocument();

    // The answer is rendered markdown, so check what a reader sees: the bold phrase as <strong>,
    // the quoted question, and the full streamed text (the code line is the last word).
    const answer = screen.getByRole("article", { name: "Assistant message" });
    expect(within(answer).getByText("placeholder answer").tagName).toBe("STRONG");
    expect(within(answer).getByRole("blockquote")).toHaveTextContent("What is RAG?");
    expect(answer).toHaveTextContent('const answer = await ask("What is RAG?");');
  });

  it("Stop ends the answer early, keeps what arrived, and brings back Send", async () => {
    // A transport we control completely: it sends the first words, then stays open (like a slow
    // server) until the request is aborted. No timers, so the test can't be flaky on a slow machine.
    let wasAborted = false;
    const neverFinishing: ChatTransport<UIMessage> = {
      async sendMessages({ abortSignal }) {
        return new ReadableStream({
          start(controller) {
            controller.enqueue({ type: "start" });
            controller.enqueue({ type: "text-start", id: "t1" });
            controller.enqueue({ type: "text-delta", id: "t1", delta: "Partial answer" });
            abortSignal?.addEventListener("abort", () => {
              wasAborted = true;
              controller.close();
            });
          },
        });
      },
      reconnectToStream: async () => null,
    };
    render(<Chat transport={neverFinishing} />);
    const user = await sendQuestion("What is RAG?");

    // The first words are on screen and the answer is still running.
    const answer = await screen.findByRole("article", { name: "Assistant message" });
    expect(answer).toHaveTextContent("Partial answer");

    await user.click(screen.getByRole("button", { name: "Stop generating" }));

    // The request was cancelled, Send is back, and the words that already arrived stay visible.
    expect(await screen.findByRole("button", { name: "Send message" })).toBeInTheDocument();
    expect(wasAborted).toBe(true);
    expect(screen.getByRole("article", { name: "Assistant message" })).toHaveTextContent(
      "Partial answer",
    );
  });

  it("'New chat' clears the conversation", async () => {
    render(<Chat transport={new MockChatTransport({ delayMs: 0 })} />);
    const user = await sendQuestion("Hello");
    await screen.findByRole("article", { name: "Assistant message" });

    await user.click(screen.getByRole("button", { name: "New chat" }));

    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "How can I help?" })).toBeInTheDocument();
  });

  it("shows an error banner when sending fails, and Retry tries again", async () => {
    // A transport that always fails, like a server that is down.
    const sendMessages = vi.fn().mockRejectedValue(new Error("Network down"));
    const failing: ChatTransport<UIMessage> = {
      sendMessages,
      reconnectToStream: async () => null,
    };
    render(<Chat transport={failing} />);

    const user = await sendQuestion("Hello");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong");

    await user.click(within(alert).getByRole("button", { name: "Retry" }));

    // The retry sent the conversation again (second call).
    await vi.waitFor(() => expect(sendMessages).toHaveBeenCalledTimes(2));
  });
});
