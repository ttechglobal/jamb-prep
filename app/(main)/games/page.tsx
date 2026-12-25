"use client";

import { ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { InviteCard } from "@/components/practice/invite-card";
import { FreePlanLine } from "@/components/premium/free-line";
import { UpsellDialog } from "@/components/premium/upsell-dialog";
import { StudyTabs } from "@/components/study/study-tabs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useGames } from "@/hooks/use-games";
import { usePremium } from "@/hooks/use-premium";
import { useAppState } from "@/lib/app-state";
import { SUBJECTS } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const nameOf = (id: string) => SUBJECTS.find((s) => s.id === id)?.shortName ?? id.charAt(0).toUpperCase() + id.slice(1);

/** EXL Learn's games, one subject at a time. */
export default function GamesPage() {
  const { data, failed, retry } = useGames();
  const { profile } = useAppState();
  const premium = usePremium();
  const [picked, setPicked] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);

  // The student's own subjects first, then the rest.
  const mine = profile?.subjectIds ?? [];
  const rank = (id: string) => (mine.includes(id) ? mine.indexOf(id) : mine.length);
  const subjects = [...new Set(data?.games.map((g) => g.subject) ?? [])].sort((a, b) => rank(a) - rank(b));
  const view = picked && subjects.includes(picked) ? picked : subjects[0];
  const items = data?.games.filter((g) => g.subject === view) ?? [];

  return (
    <div className="mx-auto max-w-xl">
      <StudyTabs active="games" />
      <header className="mb-4">
        <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">Games</h1>
        <p className="mt-0.5 text-muted-foreground">Learn it by playing.</p>
      </header>

      {failed ? (
        <div className="game-card p-4 text-center">
          <p>Couldn&apos;t load the games. Check your connection.</p>
          <Button className="mt-3" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : !data ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading the games">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : (
        <>
          <div role="group" aria-label="Subject" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {subjects.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={v === view}
                onClick={() => setPicked(v)}
                className={cn(
                  "min-h-10 shrink-0 rounded-full border-2 px-4 font-display text-sm font-semibold",
                  v === view ? "border-primary bg-secondary text-primary" : "bg-card text-muted-foreground",
                )}
              >
                {nameOf(v)}
              </button>
            ))}
          </div>

          <ul className="flex flex-col gap-3">
            {items.map((item) => {
              const open = premium || item.free;
              const card = "game-card game-tap flex w-full items-center gap-3 p-4 text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
              const inner = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-lg font-semibold leading-tight">{item.title}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{item.summary}</span>
                    <span className="mt-1 block text-xs font-semibold text-muted-foreground">
                      {item.levels} {item.levels === 1 ? "level" : "levels"}
                      {open ? "" : " · Premium"}
                    </span>
                  </span>
                  {open ? <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden /> : <Lock className="size-5 shrink-0 text-gold-edge" aria-hidden />}
                </>
              );
              return (
                <li key={item.id}>
                  {open ? (
                    <Link href={`/games/exl/${item.id}`} className={card}>
                      {inner}
                    </Link>
                  ) : (
                    <button type="button" className={card} onClick={() => setLocked(true)}>
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-col gap-3">
            <FreePlanLine>You are on the free plan. Get Premium to play every game.</FreePlanLine>
            <InviteCard />
          </div>
        </>
      )}
      <UpsellDialog open={locked} onClose={() => setLocked(false)} what="This game" />
    </div>
  );
}
