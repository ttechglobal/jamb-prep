import type { Metadata } from "next";
import { AccountGate } from "@/components/layout/account-gate";
import { ShortsFeed } from "@/components/shorts/feed";

export const metadata: Metadata = { title: "Shorts" };

/** Takes the whole screen, so it sits outside the app's header and bottom bar. */
export default function ShortsPage() {
  return (
    <main className="h-dvh overflow-hidden bg-[#0B141A]">
      <AccountGate>
        <ShortsFeed />
      </AccountGate>
    </main>
  );
}
