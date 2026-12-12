"use client";

import { Loader2, Play } from "lucide-react";
import { useState } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { RoundOptions, durationOf, type RoundChoice } from "@/components/practice/round-options";
import { FreePlanLine } from "@/components/premium/free-line";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useStartSession } from "@/hooks/use-start-session";
import { SUBJECTS } from "@/lib/catalog";
import { quickFive } from "@/lib/engine/presets";
import { QUICK_FIVE_COUNT } from "@/lib/exam-format";
import { cn } from "@/lib/utils";

const COUNTS = [QUICK_FIVE_COUNT, 10, 20] as const;
const DEFAULTS: RoundChoice = { count: QUICK_FIVE_COUNT, study: true, timer: false, minutes: null };

/** Opens after a subject is tapped, so nobody is dropped straight into a question. Five and Study are ready picked. */
export function QuickFiveSheet({ subjectId, onClose }: { subjectId: string | null; onClose: () => void }) {
  const { start, starting } = useStartSession();
  const [choice, setChoice] = useState<RoundChoice>(DEFAULTS);
  const subject = SUBJECTS.find((s) => s.id === subjectId);

  function begin() {
    if (!subjectId) return;
    const durationSec = durationOf(choice);
    // The untouched choice is a Quick Five. The database fixes a Quick Five at five, Study and no timer, so any
    // other choice is a subject round.
    if (choice.count === QUICK_FIVE_COUNT && choice.study && !durationSec) return void start(quickFive([subjectId]));
    start({ mode: "subject", subjectIds: [subjectId], count: choice.count, feedback: choice.study ? "instant" : "end", ...(durationSec ? { durationSec } : {}) });
  }

  return (
    <Dialog open={subjectId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn(
          "top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 grid-cols-[minmax(0,1fr)] gap-3 max-h-[92dvh] overflow-y-auto rounded-b-none rounded-t-3xl p-5 pb-6",
          "sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl",
        )}
      >
        {subjectId ? (
          <>
            <div className="flex items-center gap-3.5 pr-8">
              <SubjectIcon id={subjectId} className="size-14 rounded-2xl" iconClassName="size-7" />
              <div className="min-w-0">
                <p className="font-display text-xs font-semibold tracking-wide text-muted-foreground">QUICK PRACTICE</p>
                <DialogTitle className="font-display text-xl leading-tight font-semibold sm:text-2xl">{subject?.name}</DialogTitle>
              </div>
            </div>
            <DialogDescription className="sr-only">Choose how many questions, when to see the answers, and whether to use a timer.</DialogDescription>

            <RoundOptions counts={COUNTS} value={choice} onChange={setChoice} />

            <FreePlanLine />

            <Button variant="gold" size="xl" className="mt-1 w-full" disabled={starting} onClick={begin}>
              {starting ? <Loader2 className="animate-spin" aria-hidden /> : <Play className="fill-current" aria-hidden />}
              Start {choice.count} questions
            </Button>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
