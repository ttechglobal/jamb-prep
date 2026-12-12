"use client";

import { Clock } from "lucide-react";
import { defaultMinutes, isExamPace, paceText, timerOptions } from "@/lib/path/timer";
import { cn } from "@/lib/utils";

export interface RoundChoice {
  count: number;
  /** True: answers after each question. False: at the end. */
  study: boolean;
  timer: boolean;
  /** Minutes the student picked, or null for the sensible choice. */
  minutes: number | null;
}

/** A choice made for another count may no longer fit; fall back to the sensible one. */
function minutesOf({ count, minutes }: RoundChoice) {
  return minutes !== null && timerOptions(count).includes(minutes) ? minutes : defaultMinutes(count);
}

/** Seconds for the whole round, or null with the timer off. */
export function durationOf(choice: RoundChoice) {
  return choice.timer ? minutesOf(choice) * 60 : null;
}

/** How many questions, when to see the answers, and the timer. Shared by a topic on the path and Quick Five. */
export function RoundOptions({ counts, value, onChange }: { counts: readonly number[]; value: RoundChoice; onChange: (next: RoundChoice) => void }) {
  const { count, study, timer } = value;
  const options = timerOptions(count);
  const minutes = minutesOf(value);
  return (
    <>
      <p className="mt-2 text-xs font-semibold tracking-wide text-muted-foreground">QUESTIONS</p>
      <div role="group" aria-label="How many questions" className="grid auto-cols-fr grid-flow-col gap-2">
        {counts.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={count === n}
            onClick={() => onChange({ ...value, count: n })}
            className={cn(
              "min-h-12 rounded-xl border-2 font-display text-lg font-semibold",
              count === n ? "border-primary bg-secondary text-primary" : "text-muted-foreground hover:bg-muted",
            )}
          >
            {n}
          </button>
        ))}
      </div>

      <p className="mt-2 text-xs font-semibold tracking-wide text-muted-foreground">ANSWERS</p>
      <div role="group" aria-label="When to see the answers" className="grid grid-cols-2 gap-2">
        {[
          { value: true, label: "Study", note: "After each question" },
          { value: false, label: "Practice", note: "At the end" },
        ].map((m) => (
          <button
            key={m.label}
            type="button"
            aria-pressed={study === m.value}
            onClick={() => onChange({ ...value, study: m.value })}
            className={cn(
              "rounded-xl border-2 px-3 py-2 text-left",
              study === m.value ? "border-primary bg-secondary text-primary" : "text-muted-foreground hover:bg-muted",
            )}
          >
            <span className="block font-display font-semibold">{m.label}</span>
            <span className="block text-xs font-medium">{m.note}</span>
          </button>
        ))}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={timer}
        onClick={() => onChange({ ...value, timer: !timer })}
        className="flex w-full items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-flame-soft text-flame">
          <Clock className="size-5" strokeWidth={2.4} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display font-semibold">Timer</span>
          <span className="block text-xs text-muted-foreground">
            {timer ? `${minutes} min for all ${count} questions` : "Off"}
          </span>
        </span>
        <span aria-hidden className={cn("relative h-7 w-12 shrink-0 rounded-full transition", timer ? "bg-primary" : "bg-border")}>
          <span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition-all", timer ? "left-[1.35rem]" : "left-0.5")} />
        </span>
      </button>

      {timer ? (
        <div>
          <div role="group" aria-label="Minutes for the whole round" className="grid grid-cols-5 gap-2">
            {options.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={minutes === m}
                onClick={() => onChange({ ...value, minutes: m })}
                className={cn(
                  "min-h-11 rounded-xl border-2 font-display font-semibold",
                  minutes === m ? "border-primary bg-secondary text-primary" : "text-muted-foreground hover:bg-muted",
                )}
              >
                {m}
                <span className="text-xs font-medium"> min</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {paceText(minutes, count)}
            {isExamPace(minutes, count) ? ". About the pace of the real exam" : ""}
          </p>
        </div>
      ) : null}
    </>
  );
}
