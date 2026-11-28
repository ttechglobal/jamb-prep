"use client";

import { BookOpen, ChevronRight, Loader2, Play, Star, Trophy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { UnitLesson } from "@/lib/read/for-unit";
import type { PathUnit } from "@/lib/path/types";
import { cn } from "@/lib/utils";

/** What each star asks for, over the last three rounds on a topic. */
const GOALS = [
  { stars: 1, title: "1 star", text: "50% or more" },
  { stars: 2, title: "2 stars: done", text: "70% or more. Moves you on to the next topic" },
  { stars: 3, title: "3 stars: solid", text: "90% or more" },
];

export type SheetTarget = { kind: "unit"; unit: PathUnit; share: number; number: number } | { kind: "check"; unitIds: string[]; names: string[] };

/** The bottom sheet that opens from a node: what the unit is, what its stars need, and a Start button. */
const COUNTS = [5, 10] as const;

export function UnitSheet({
  target,
  starting,
  lessons,
  onStart,
  onClose,
}: {
  target: SheetTarget | null;
  starting: boolean;
  /** Notes for the open topic, when there are any. */
  lessons: UnitLesson[];
  onStart: (count: number) => void;
  onClose: () => void;
}) {
  const [count, setCount] = useState<number>(10);
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn(
          "top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 grid-cols-[minmax(0,1fr)] gap-3 max-h-[92dvh] overflow-y-auto rounded-b-none rounded-t-3xl p-5 pb-6",
          "sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl",
        )}
      >
        {target?.kind === "unit" ? (
          <>
            <div className="flex items-center gap-3.5 pr-8">
              <span className="grid size-16 shrink-0 place-items-center rounded-full border-b-[6px] border-[#4C1D95] bg-violet text-white">
                <Play className="ml-0.5 size-8 fill-current" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-display text-xs font-semibold tracking-wide text-violet">TOPIC {target.number}</p>
                <DialogTitle className="font-display text-xl leading-tight font-semibold sm:text-2xl">{target.unit.name}</DialogTitle>
              </div>
            </div>
            <DialogDescription className="text-sm leading-snug text-muted-foreground">
              {target.share >= 2 ? `Comes up in about 1 in ${target.share} questions. ` : ""}
              Read the notes, or practise with an explanation after every question.
            </DialogDescription>

            <section aria-label="Your score on this topic" className="order-last rounded-2xl border-2 bg-background p-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground">YOUR SCORE</p>
                  <p className="font-display text-3xl leading-none font-semibold">{target.unit.percent === null ? "0%" : `${target.unit.percent}%`}</p>
                </div>
                <div role="img" aria-label={`${target.unit.rounds} of 3 rounds played`} className="flex gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className={cn(
                        "grid size-9 place-items-center rounded-full border-2 font-display text-sm font-semibold",
                        i < target.unit.rounds ? "border-primary bg-primary text-primary-foreground" : "border-dashed text-muted-foreground",
                      )}
                    >
                      {i + 1}
                    </span>
                  ))}
                </div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {target.unit.rounds < 3
                  ? `Play 3 rounds on this topic. Your stars come from your score across them. ${3 - target.unit.rounds} to go.`
                  : "Your last three rounds. The oldest drops off as you play more, so the score keeps up with you."}
              </p>
              <ul className="mt-3 flex flex-col gap-1.5">
                {GOALS.map((g) => {
                  const earned = target.unit.stars >= g.stars;
                  return (
                    <li key={g.stars} className={cn("flex items-center gap-3 rounded-xl border-2 px-3 py-1.5", earned ? "border-gold bg-gold-soft" : "bg-card")}>
                      <span className="flex w-14 shrink-0 gap-0.5" aria-hidden>
                        {Array.from({ length: g.stars }).map((_, i) => (
                          <Star key={i} className={cn("size-4", earned ? "fill-gold text-gold-edge" : "fill-muted text-border")} strokeWidth={1.8} />
                        ))}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold leading-tight">
                          {g.title}
                          {earned ? <span className="sr-only"> (earned)</span> : null}
                        </p>
                        <p className="text-xs text-muted-foreground">{g.text}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
            {target.unit.revisit ? (
              <p className="rounded-xl bg-flame-soft px-3 py-2 text-sm text-flame">Come back to this one. It has been a while, or your recent answers slipped. A round will bring it back.</p>
            ) : null}
            <p className="order-last text-center text-xs text-muted-foreground">A round counts from any practice mode, as long as it has 5 or more questions on this topic.</p>
          </>
        ) : target?.kind === "check" ? (
          <>
            <div className="flex items-center gap-3.5 pr-8">
              <span className="grid h-[4.5rem] w-[5.25rem] shrink-0 place-items-center rounded-[1.4rem] border-[3px] border-dashed border-violet bg-violet-soft text-violet">
                <Trophy className="size-8" aria-hidden />
              </span>
              <div>
                <p className="font-display text-xs font-semibold tracking-wide text-violet">CHECKPOINT</p>
                <DialogTitle className="font-display text-2xl leading-tight font-semibold">Mixed check</DialogTitle>
              </div>
            </div>
            <DialogDescription className="text-sm leading-snug text-muted-foreground">
              Ten questions drawn from the topics in this section. A good test of what has stuck.
            </DialogDescription>
            <ul className="flex flex-wrap gap-1.5">
              {target.names.map((n) => (
                <li key={n} className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
                  {n}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {target?.kind === "unit" ? (
          <>
            <div role="group" aria-label="How many questions" className="mt-1 grid grid-cols-2 gap-2">
              {COUNTS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={count === n}
                  onClick={() => setCount(n)}
                  className={cn(
                    "min-h-11 rounded-xl border-2 font-display text-base font-semibold",
                    count === n ? "border-primary bg-secondary text-primary" : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {n} questions
                </button>
              ))}
            </div>
            <Button variant="gold" size="xl" className="w-full" disabled={starting} onClick={() => onStart(count)}>
              {starting ? <Loader2 className="animate-spin" aria-hidden /> : <Play className="fill-current" aria-hidden />}
              Practise {count} questions
            </Button>
            {lessons.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {lessons.map((l) => (
                  <li key={l.id}>
                    <Link
                      href={`/read/${l.id}`}
                      className="flex min-h-12 items-center gap-3 rounded-2xl border-2 bg-card px-3 py-2 transition hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-sky-soft text-sky">
                        <BookOpen className="size-4" strokeWidth={2.4} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-sky">READ</span>
                        <span className="block truncate font-display text-[0.98rem] font-semibold leading-tight">{l.title}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex min-h-12 items-center gap-3 rounded-2xl border-2 border-dashed px-3 py-2 text-muted-foreground">
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted">
                  <BookOpen className="size-4" strokeWidth={2.4} />
                </span>
                <span className="min-w-0 text-sm leading-snug">
                  <span className="block font-semibold">Read</span>
                  Notes for this topic are on their way.
                </span>
              </div>
            )}
          </>
        ) : (
          <Button variant="gold" size="xl" className="mt-1 w-full" disabled={starting} onClick={() => onStart(10)}>
            {starting ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Start mixed check
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
