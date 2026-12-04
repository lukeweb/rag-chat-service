/**
 * Get the plain text of a chat message.
 *
 * In the AI SDK a message isn't one string: it is a list of **parts**. A user message might be
 * [text, file]; an assistant message might be [reasoning, tool call, text, source, …]. The UI renders
 * each kind differently. Often we just want "what did they write?", which means joining all the
 * `text` parts and ignoring the rest.
 */
import { isTextUIPart, type UIMessage } from "ai";

export function getMessageText(message: UIMessage): string {
  return (
    message.parts
      // `isTextUIPart` is a "type guard": after filtering, TypeScript knows each part has `.text`.
      .filter(isTextUIPart)
      .map((part) => part.text)
      .join("")
  );
}
