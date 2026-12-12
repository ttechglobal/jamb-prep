"use client";

import { Loader2, Play, Trophy } from "lucide-react";
import { useState } from "react";
import { StarPips } from "@/components/path/path-node";
import { RoundOptions, durationOf, type RoundChoice } from "@/components/practice/round-options";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { PathUnit } from "@/lib/path/types";
import { cn } from "@/lib/utils";

export type SheetTarget = { kind: "unit"; unit: PathUnit; share: number; number: number } | { kind: "check"; unitIds: string[]; names: string[] };

const COUNTS = [5, 10, 20] as const;

/**
 * The bottom sheet that opens from a node. For a topic: how many questions, an optional timer for the whole round, and
 * Start. The timer is off until the student turns it on, and only offers minutes that make sense for the round.
 */
export function UnitSheet({
  target,
  starting,
  onStart,
  onClose,
}: {
  target: SheetTarget | null;
  starting: boolean;
  /** `durationSec` is set only when the timer is on. `feedback` is "instant" for Study, "end" for Practice. */
  onStart: (count: number, durationSec: number | null, feedback: "instant" | "end") => void;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<RoundChoice>({ count: 10, study: true, timer: false, minutes: null });
  const { count } = options;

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
                <span className="mt-1 flex items-center gap-2">
                  <StarPips count={target.unit.stars} />
                  {target.unit.percent !== null ? <span className="text-xs font-medium text-muted-foreground">{target.unit.percent}%</span> : null}
                </span>
              </div>
            </div>
            <DialogDescription className="sr-only">Choose how many questions to practise, and whether to use a timer.</DialogDescription>

            {target.unit.revisit ? (
              <p className="rounded-xl bg-flame-soft px-3 py-2 text-sm text-flame">Come back to this one. It has been a while, or your recent answers slipped.</p>
            ) : null}

            <RoundOptions counts={COUNTS} value={options} onChange={setOptions} />

            <Button variant="gold" size="xl" className="mt-1 w-full" disabled={starting} onClick={() => onStart(count, durationOf(options), options.study ? "instant" : "end")}>
              {starting ? <Loader2 className="animate-spin" aria-hidden /> : <Play className="fill-current" aria-hidden />}
              Practise {count} questions
            </Button>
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
            <Button variant="gold" size="xl" className="mt-1 w-full" disabled={starting} onClick={() => onStart(10, null, "instant")}>
              {starting ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Start mixed check
            </Button>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
