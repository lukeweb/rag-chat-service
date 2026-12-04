/**
 * Home page, served at "/".
 *
 * A Server Component that just places the chat window on the page. All the interactive work
 * happens inside <Chat />, which is a Client Component.
 */
import { Chat } from "@/components/chat/Chat";

export default function Home() {
  return (
    // `min-h-0` lets this area shrink to fit the screen, so only the message list scrolls
    // (without it, a long conversation would push the input box off the bottom of the page).
    <main className="flex min-h-0 flex-1 flex-col">
      <Chat />
    </main>
  );
}
