"use client";

import Link from "next/link";
import { ChevronRight, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { usePremium } from "@/hooks/use-premium";
import { monthlyMock } from "@/lib/quiz/monthly";

const day = (date: string) => new Date(`${date}T12:00:00+01:00`).toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short" });

/** The monthly mock, under Quick Five, around the days it runs. */
export function MonthlyMockCard() {
  // Today's date is only known in the browser, so the card appears after the page loads.
  const premium = usePremium();
  const [mock, setMock] = useState<ReturnType<typeof monthlyMock>>(null);

  useEffect(() => {
    const timer = setTimeout(() => setMock(monthlyMock()), 0);
    return () => clearTimeout(timer);
  }, []);

  if (!mock) return null;

  const locked = !mock.free && !premium;
  const line = {
    soon: `${day(mock.opens)} and ${day(mock.closes)}${locked ? " · Premium" : "."}`,
    open: `Open now until ${day(mock.closes)}, 10pm${locked ? " · Premium" : ". See where you rank."}`,
    over: "See your score and answers.",
  }[mock.state];

  return (
    <Link href={`/community/${mock.code}`} className="game-card game-tap flex items-center gap-3.5 p-4 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gold-soft text-gold-edge">
        <Trophy className="size-6" strokeWidth={2.4} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-semibold leading-tight">{mock.title}</span>
        <span className="block text-sm text-muted-foreground">{line}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
