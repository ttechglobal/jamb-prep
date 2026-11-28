"use client";

import { Check, Minus, X as Cross } from "lucide-react";
import { SolutionView } from "@/components/content/solution-view";
import type { OptionKey, QuestionReveal } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The answer card, shared by live practice and review so both read the same: the verdict, then the whole
 * explanation, with nothing to open. ("Why the others are wrong" is the one part that stays folded.)
 * With `scroll` the explanation scrolls inside the card, so the verdict above and `children` below stay in reach.
 */
export function AnswerFeedback({
  reveal,
  selected,
  combo = 0,
  scroll = false,
  className,
  children,
}: {
  reveal: QuestionReveal;
  selected: OptionKey | null;
  combo?: number;
  scroll?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const solution = reveal.solution;
  const correct = selected === reveal.correctOption;
  const skipped = selected === null;
  const title = correct
    ? combo >= 3
      ? `${combo} in a row!`
      : "Correct!"
    : skipped
      ? `Skipped. The answer is ${reveal.correctOption}`
      : `The answer is ${reveal.correctOption}`;

  return (
    <div
      className={cn(
        "flex flex-col rounded-2xl border-2 border-b-[6px] p-4",
        correct ? "border-success bg-success-soft" : skipped ? "border-border bg-card" : "border-destructive bg-danger-soft",
        className,
      )}
    >
      <div role="status" className="flex shrink-0 items-center gap-3">
        <span
          aria-hidden
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full text-white",
            correct ? "bg-success" : skipped ? "bg-muted-foreground" : "bg-destructive",
          )}
        >
          {correct ? (
            <Check className="size-6" strokeWidth={3.5} />
          ) : skipped ? (
            <Minus className="size-6" strokeWidth={3.5} />
          ) : (
            <Cross className="size-6" strokeWidth={3.5} />
          )}
        </span>
        <p
          className={cn(
            "min-w-0 flex-1 font-display text-xl font-semibold leading-tight",
            correct ? "text-primary-edge" : skipped ? "text-foreground" : "text-destructive-edge",
          )}
        >
          {title}
        </p>
      </div>

      {solution ? (
        <div className={cn("min-h-0", scroll && "-mx-1 overflow-y-auto px-1")}>
          <SolutionView solution={solution} selected={selected} />
        </div>
      ) : null}

      {children ? <div className="shrink-0">{children}</div> : null}
    </div>
  );
}
