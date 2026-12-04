/**
 * Tests for getMessageText: turning a message's list of parts into one plain string.
 *
 * Pure function tests: build a message object by hand, call the function, compare the result.
 * No rendering and no fake browser needed.
 */
import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import { getMessageText } from "./get-message-text";

describe("getMessageText", () => {
  it("joins all text parts in order", () => {
    const message: UIMessage = {
      id: "1",
      role: "assistant",
      parts: [
        { type: "text", text: "Hello, " },
        { type: "text", text: "world" },
      ],
    };

    expect(getMessageText(message)).toBe("Hello, world");
  });

  it("ignores parts that are not text", () => {
    const message: UIMessage = {
      id: "2",
      role: "assistant",
      parts: [
        { type: "step-start" },
        { type: "text", text: "Answer" },
        { type: "source-url", sourceId: "s1", url: "https://example.com" },
      ],
    };

    expect(getMessageText(message)).toBe("Answer");
  });

  it("returns an empty string for a message without text", () => {
    const message: UIMessage = { id: "3", role: "user", parts: [] };

    expect(getMessageText(message)).toBe("");
  });
});
