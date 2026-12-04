/**
 * Root layout: the HTML "frame" (<html> and <body>) that wraps every page of the app.
 *
 * In the Next.js App Router, `layout.tsx` files wrap the `page.tsx` files in their folder (and below).
 * This one is at the root of `app/`, so it wraps everything. It's a Server Component: it renders on
 * the server and sends plain HTML to the browser.
 */
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// `next/font` downloads the fonts at build time and serves them from our own app (no request to
// Google from the user's browser). Each font is exposed as a CSS variable used in globals.css.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Shown in the browser tab and used by search engines / link previews.
export const metadata: Metadata = {
  title: "RAG Chat",
  description: "Chat with your documents: answers grounded in retrieved sources.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      // `h-full` + `h-dvh` on body make the app exactly one screen tall, so the chat can keep the
      // input box pinned at the bottom and scroll only the messages. (`dvh` = "dynamic viewport
      // height", which stays correct on phones when the address bar shows/hides.)
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex h-dvh flex-col font-sans">{children}</body>
    </html>
  );
}
