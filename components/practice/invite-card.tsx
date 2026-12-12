"use client";

import Link from "next/link";
import { ChevronRight, Gift } from "lucide-react";
import { useAppState } from "@/lib/app-state";

/** Points for inviting friends, for signed-in students. No request is made here, so the page stays as light as before. */
export function InviteCard() {
  const { isGuest } = useAppState();
  if (isGuest) return null;
  return (
    <Link href="/invite" className="game-card game-tap flex items-center gap-3.5 border-gold-edge/30 bg-gold-soft p-4 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gold text-gold-ink">
        <Gift className="size-6" strokeWidth={2.4} />
      </span>
      <span className="min-w-0 flex-1 text-gold-ink">
        <span className="block font-display text-lg font-semibold leading-tight">Invite friends, earn rewards</span>
        <span className="block text-sm">Points for every friend who joins.</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-gold-ink" aria-hidden />
    </Link>
  );
}
