/**
 * Markdown: renders an assistant answer written in markdown as formatted HTML.
 *
 * Why: LLMs answer in markdown (**bold**, lists, `code`, tables…). Shown as plain text, you'd see the
 * raw `**` and `-` symbols. `react-markdown` turns the text into React elements; `remark-gfm` adds
 * "GitHub Flavored Markdown" extras that LLMs use a lot: tables, ~~strikethrough~~, task lists and
 * auto-links.
 *
 * Safety: an answer can contain text we don't control (e.g. quoted from a document). react-markdown
 * never renders raw HTML from the text (a `<script>` shows up as plain text, it doesn't run) and
 * removes dangerous links such as `javascript:…`. Images are shown as links and never loaded (see
 * MarkdownImage below). Never add `rehype-raw` (which renders raw HTML) without a sanitizer.
 */
"use client";
// ^ MarkdownImage below reads React context (useContext), which only works in Client Components.

import { createContext, useContext, type ComponentProps, type ElementType, type JSX } from "react";
import ReactMarkdown, { type Components, type ExtraProps } from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Make a component that renders HTML tag `tag` with our Tailwind classes.
 *
 * react-markdown calls it with the element's usual props (children, href, …) plus `node`, an
 * internal syntax-tree object. We pull `node` out so it doesn't end up as an HTML attribute, and
 * pass everything else on.
 *
 * Example: `styled("p", "mb-4")` renders every paragraph as `<p class="mb-4">…</p>`.
 */
function styled<Tag extends keyof JSX.IntrinsicElements>(tag: Tag, className: string) {
  function StyledElement({ node, ...props }: ComponentProps<Tag> & ExtraProps) {
    // `tag` is a string like "p"; JSX needs it in a capitalized variable to treat it as a tag name.
    const Element = tag as ElementType;
    return <Element className={className} {...props} />;
  }
  return StyledElement;
}

/**
 * "Am I inside a link?" React context lets a component pass a value to everything rendered inside
 * it, however deep, without threading props through every level. Links set it to `true`, and
 * images read it (see MarkdownImage).
 */
const InsideLinkContext = createContext(false);

/**
 * Images are NEVER loaded. A browser fetches an <img> as soon as it appears, with no click. An answer
 * (e.g. steered by hidden text in a retrieved document) could put conversation data into an image
 * URL and leak it to someone else's server. So we show a link instead; the user decides whether to
 * open it. (react-markdown has already cleaned the URL, so `javascript:` / `data:` URLs arrive empty
 * and are dropped here.)
 *
 * Inside a link (`[![badge](img)](page)`) we show plain text instead: a link inside a link is
 * invalid HTML, and the outer link already makes it clickable.
 */
function MarkdownImage({ src, alt }: ComponentProps<"img"> & ExtraProps) {
  const insideLink = useContext(InsideLinkContext);
  if (typeof src !== "string" || src === "") return null;

  const label = `Image: ${alt || src}`;
  if (insideLink) return <>{label}</>;
  return (
    <a className="underline underline-offset-2" href={src} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
}

/** How each markdown element is drawn. Each entry replaces one HTML tag with a styled version. */
const components: Components = {
  p: styled("p", "mb-4 last:mb-0"),
  h1: styled("h1", "mt-6 mb-3 text-2xl font-semibold"),
  h2: styled("h2", "mt-6 mb-3 text-xl font-semibold"),
  h3: styled("h3", "mt-4 mb-2 text-lg font-semibold"),
  ul: styled("ul", "mb-4 list-disc space-y-1 pl-6"),
  ol: styled("ol", "mb-4 list-decimal space-y-1 pl-6"),
  blockquote: styled(
    "blockquote",
    "mb-4 border-l-4 border-zinc-300 pl-4 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400",
  ),
  hr: styled("hr", "my-6 border-zinc-200 dark:border-zinc-800"),
  // Inline `code`. Inside a code block (<pre><code>), the `pre` styles below reset these.
  code: styled("code", "rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[0.9em] dark:bg-zinc-800"),
  // Code blocks: dark box that scrolls sideways instead of breaking long lines.
  // `[&>code]:…` styles the <code> directly inside this <pre> (Tailwind "arbitrary variant").
  pre: styled(
    "pre",
    "mb-4 overflow-x-auto rounded-xl bg-zinc-900 p-4 text-sm text-zinc-100 [&>code]:bg-transparent [&>code]:p-0",
  ),
  th: styled("th", "border border-zinc-300 px-3 py-1.5 text-left font-semibold dark:border-zinc-700"),
  td: styled("td", "border border-zinc-300 px-3 py-1.5 dark:border-zinc-700"),

  // These elements need more than a class, so they're written out in full:

  // Links from an answer open in a new tab, so the chat stays open. `rel="noopener noreferrer"`
  // stops the opened page from controlling our tab (standard safety for target="_blank").
  // Everything inside the link can see `InsideLinkContext = true`.
  a: ({ node, ...props }) => (
    <InsideLinkContext value={true}>
      <a className="underline underline-offset-2" target="_blank" rel="noopener noreferrer" {...props} />
    </InsideLinkContext>
  ),
  img: MarkdownImage,
  // Tables can be wider than the chat column, so wrap them in a box that scrolls sideways.
  table: ({ node, ...props }) => (
    <div className="mb-4 overflow-x-auto">
      <table className="w-full border-collapse text-sm" {...props} />
    </div>
  ),
};

export function Markdown({ text }: { text: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {text}
    </ReactMarkdown>
  );
}
