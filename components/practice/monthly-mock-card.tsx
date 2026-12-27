"use client";

import Link from "next/link";
import { ChevronRight, Trophy } from "lucide-react";
import { useMockDates } from "@/components/quiz/mock-home";
import { usePremium } from "@/hooks/use-premium";
import { dayName } from "@/lib/quiz/monthly";
import { cn } from "@/lib/utils";

/** The way into Monthly mock: on Practice under Quick Five, and on Progress. It says when one is live. */
export function MonthlyMockCard() {
  const premium = usePremium();
  const dates = useMockDates();
  if (!dates) return null;

  const mock = dates.current;
  const first = mock.oneFree && !premium;
  const line = {
    soon: `${mock.title}: ${dayName(mock.opens)}${first ? " · your first is free" : ""}`,
    open: `Live now until ${dayName(mock.closes)}, 10pm${first ? " · your first is free" : ""}`,
    late: `${mock.title}: see the ranking, or take it if you missed it`,
    over: "See your scores and the ranking.",
  }[mock.state];

  return (
    <Link
      href="/community/mock"
      className={cn("game-card game-tap flex items-center gap-3.5 p-4 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50", mock.state === "open" && "border-gold-edge bg-gold-soft")}
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gold-soft text-gold-edge">
        <Trophy className="size-6" strokeWidth={2.4} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-semibold leading-tight">Monthly mock</span>
        <span className="block text-sm text-muted-foreground">{line}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
