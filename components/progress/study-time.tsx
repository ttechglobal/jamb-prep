"use client";

import Link from "next/link";
import { dayKey, formatMinutes } from "@/lib/study/focus-log";
import { useStudyTimer } from "@/lib/study/session";
import { cn } from "@/lib/utils";

const LABELS = ["M", "T", "W", "T", "F", "S", "S"];

/** Today, this week and last week (Monday to Sunday). Counted on this device as the student studies. */
export function StudyTimeCard() {
  const t = useStudyTimer();
  if (!t.ready) return null;

  const now = new Date();
  const fromMonday = (now.getDay() + 6) % 7;
  const week = (back: number) =>
    LABELS.map((_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - fromMonday - back * 7 + i);
      return t.log[dayKey(d)] ?? 0;
    });
  const sum = (days: number[]) => days.reduce((n, s) => n + s, 0);
  const days = week(0);
  const top = Math.max(...days, 30 * 60);

  return (
    <section aria-labelledby="time-title" className="game-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="time-title" className="font-display text-lg font-semibold">
          Study time
        </h2>
        <Link href="/study" className="inline-flex min-h-11 items-center font-display text-sm font-semibold text-sky hover:underline">
          Study timer
        </Link>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {(
          [
            [days[fromMonday], "today"],
            [sum(days), "this week"],
            [sum(week(1)), "last week"],
          ] as const
        ).map(([seconds, label]) => (
          <div key={label}>
            <dd className="font-display text-xl font-semibold leading-none">{formatMinutes(seconds)}</dd>
            <dt className="mt-1 text-xs text-muted-foreground">{label}</dt>
          </div>
        ))}
      </dl>
      <ul aria-label="Time studied each day this week" className="mt-4 flex h-16 items-end gap-2">
        {days.map((seconds, i) => (
          <li key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={formatMinutes(seconds)}>
            <span
              className={cn("w-full rounded-md", seconds > 0 ? (i === fromMonday ? "bg-primary" : "bg-primary/55") : "bg-muted")}
              style={{ height: `${Math.max(8, (seconds / top) * 100)}%` }}
            />
            <span className={cn("text-[0.7rem] font-semibold", i === fromMonday ? "text-foreground" : "text-muted-foreground")}>{LABELS[i]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Counts by itself while you practise, read and play on this device.</p>
    </section>
  );
}
