/**
 * MessageBubble: shows one chat message.
 *
 * Same layout as other chat apps:
 *   - your messages: a gray bubble on the right
 *   - assistant messages: formatted markdown on the left, next to a small avatar
 *
 * This is a "presentational" component: it only gets data through props and draws it. It has no
 * state and doesn't talk to the server, which makes it easy to understand and test.
 */
import type { UIMessage } from "ai";
import { getMessageText } from "@/shared/chat/get-message-text";
import { Markdown } from "./Markdown";

// Props = the inputs of a component, like function parameters. A type describes what's allowed.
type MessageBubbleProps = {
  message: UIMessage;
};

export function MessageBubble({ message }: MessageBubbleProps) {
  const text = getMessageText(message);

  if (message.role === "user") {
    return (
      // <article> marks a self-contained piece of content. `aria-label` gives screen readers
      // (and our tests) a name for it.
      <article aria-label="Your message" className="flex justify-end">
        {/* `whitespace-pre-wrap` keeps the line breaks the user typed (Shift+Enter). */}
        <div className="max-w-[85%] rounded-3xl bg-zinc-100 px-4 py-2.5 whitespace-pre-wrap wrap-break-word dark:bg-zinc-800">
          {text}
        </div>
      </article>
    );
  }

  return (
    <article aria-label="Assistant message" className="flex gap-3">
      <AssistantAvatar />
      {/* `min-w-0` lets long words/URLs wrap instead of stretching the layout sideways.
          Assistant answers are markdown, so render them formatted (user text stays plain). */}
      <div className="min-w-0 flex-1 pt-0.5 leading-7 wrap-break-word">
        <Markdown text={text} />
      </div>
    </article>
  );
}

/** A small round badge shown next to assistant messages (also reused by the "thinking" indicator). */
export function AssistantAvatar() {
  return (
    <div
      // Purely decorative: the article's label already says it's the assistant, so hide it from
      // screen readers to avoid reading "AI" before every answer.
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-semibold text-background"
    >
      AI
    </div>
  );
}
