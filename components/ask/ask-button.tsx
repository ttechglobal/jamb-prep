"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircleQuestion } from "lucide-react";
import { isFocusedPage } from "@/lib/games/session-route";

/** A floating button, bottom right, that opens Ask. It stays out of the way on full-screen pages such as a practice session. */
export function AskButton() {
  const pathname = usePathname();
  if (isFocusedPage(pathname)) return null;
  return (
    <Link
      href="/ask"
      className="fixed bottom-24 right-4 z-30 inline-flex h-12 items-center gap-2 rounded-full border-b-4 border-primary-edge bg-primary px-4 font-display font-semibold text-primary-foreground shadow-lg transition-transform active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:bottom-6 sm:right-6"
    >
      <MessageCircleQuestion className="size-5" aria-hidden />
      Ask
    </Link>
  );
}
