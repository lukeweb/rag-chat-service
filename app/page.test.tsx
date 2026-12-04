/**
 * Smoke test for the home page: when the page opens, the chat window is there.
 *
 * Testing Library's idea: query the page the way a user would see it (by role, label, text),
 * not by CSS classes or internal details. Then tests keep passing when the styling changes.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import Home from "./page";

describe("Home page", () => {
  it("opens with the chat window: title, empty conversation and message box", () => {
    render(<Home />);

    expect(screen.getByRole("heading", { name: "RAG Chat" })).toBeInTheDocument();
    expect(screen.getByRole("log", { name: "Conversation" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "How can I help?" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message" })).toBeInTheDocument();
  });
});
