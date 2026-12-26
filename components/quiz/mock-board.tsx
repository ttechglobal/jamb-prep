"use client";

import { useEffect, useState } from "react";
import { type LeaderRow, quizLeaderboard } from "@/lib/quiz/client";
import { boardMock } from "@/lib/quiz/monthly";
import { cn } from "@/lib/utils";

const MEDAL: Record<number, string> = {
  1: "bg-gold text-gold-ink",
  2: "bg-muted text-foreground",
  3: "bg-flame-soft text-flame",
};

/** The mock on show and its board. `rows` is null while loading, or when the board could not be read. */
export function useMockBoard() {
  const [mock, setMock] = useState<ReturnType<typeof boardMock>>(null);
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // Today's date is only known in the browser.
    const timer = setTimeout(() => {
      const current = boardMock();
      setMock(current);
      if (!current || current.state === "soon") return;
      quizLeaderboard(current.code, null).then(setRows, () => setFailed(true));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  return { mock, rows, failed };
}

/** Places in a monthly mock: name, course, score out of 400. */
export function MockBoard({ rows }: { rows: LeaderRow[] }) {
  return (
    <ol className="divide-y">
      {rows.map((r, i) => (
        <li key={i} className={cn("flex items-center gap-3 py-2.5", r.me && "text-primary")}>
          <span className={cn("grid size-8 shrink-0 place-items-center rounded-full font-display text-sm font-semibold tabular-nums", MEDAL[r.rank])}>
            {r.rank}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate font-semibold">
              {r.name}
              {r.me ? " (you)" : ""}
            </span>
            {r.course ? <span className="block truncate text-sm text-muted-foreground">{r.course}</span> : null}
          </span>
          <span className="font-display font-semibold tabular-nums">{r.score}</span>
        </li>
      ))}
    </ol>
  );
}
