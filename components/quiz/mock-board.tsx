"use client";

import { useEffect, useState } from "react";
import { type MockMonth, type RankRow, mockMonth } from "@/lib/quiz/month";
import { cn } from "@/lib/utils";

const MEDAL: Record<number, string> = {
  1: "bg-gold text-gold-ink",
  2: "bg-muted text-foreground",
  3: "bg-flame-soft text-flame",
};

/** A month's ranking. `data` is null while loading; `failed` when it could not be read. */
export function useMockMonth(month: string | null) {
  const [state, setState] = useState<{ month: string; data: MockMonth | null; failed: boolean } | null>(null);

  useEffect(() => {
    if (!month) return;
    mockMonth(month).then(
      (data) => setState({ month, data, failed: false }),
      () => setState({ month, data: null, failed: true }),
    );
  }, [month]);

  const current = state?.month === month ? state : null;
  return { data: current?.data ?? null, failed: current?.failed ?? false };
}

/** Places in a mock or a month: name, course, score out of 400. */
export function MockBoard({ rows }: { rows: { rank: number; name: string; course?: string | null; score?: number | null; mocks?: number; me?: boolean }[] }) {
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
            <span className="block truncate text-sm text-muted-foreground">
              {[r.course, r.mocks && r.mocks > 1 ? `average of ${r.mocks} mocks` : null].filter(Boolean).join(" · ")}
            </span>
          </span>
          <span className="font-display font-semibold tabular-nums">{r.score}</span>
        </li>
      ))}
    </ol>
  );
}

const STEPS = [
  { block: "h-24 bg-gold text-gold-ink", order: "order-2", label: "1st" },
  { block: "h-18 bg-muted text-foreground", order: "order-1", label: "2nd" },
  { block: "h-14 bg-flame-soft text-flame", order: "order-3", label: "3rd" },
];

/** The top three, on the dark header. */
export function Podium({ rows }: { rows: RankRow[] }) {
  return (
    <ol className="flex items-end gap-2 text-center">
      {rows.slice(0, 3).map((r, i) => (
        <li key={i} className={cn("min-w-0 flex-1", STEPS[i].order)}>
          <p className="truncate font-semibold">{r.name}</p>
          <p className="truncate text-xs text-white/75">{r.course ?? "\u00a0"}</p>
          <div className={cn("mt-1.5 flex flex-col items-center justify-center rounded-t-2xl font-display font-semibold", STEPS[i].block)}>
            <span className="text-xs">{STEPS[i].label}</span>
            <span className="text-xl tabular-nums">{r.score}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
