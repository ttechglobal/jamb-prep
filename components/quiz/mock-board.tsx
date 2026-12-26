"use client";

import { Crown } from "lucide-react";
import { useEffect, useState } from "react";
import { type MockMonth, mockMonth } from "@/lib/quiz/month";
import { cn } from "@/lib/utils";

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

interface Row {
  rank: number;
  name: string;
  course?: string | null;
  score?: number | null;
  mocks?: number;
  me?: boolean;
}

const TINTS = ["bg-sky-soft text-sky", "bg-violet-soft text-violet", "bg-flame-soft text-flame", "bg-gold-soft text-gold-ink", "bg-success-soft text-primary"];

/** Initials in a colour that stays the same for a name. */
function Avatar({ name, className }: { name: string; className?: string }) {
  const words = name.trim().split(/\s+/);
  const initials = `${words[0]?.[0] ?? ""}${words.length > 1 ? (words[words.length - 1][0] ?? "") : ""}`.toUpperCase();
  const tint = TINTS[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % TINTS.length];
  return (
    <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-full font-display text-sm font-semibold", tint, className)}>
      {initials}
    </span>
  );
}

/** Places in a mock or a month: place, who, score out of 400. */
export function MockBoard({ rows }: { rows: Row[] }) {
  return (
    <ol className="space-y-1">
      {rows.map((r, i) => (
        <li key={i} className={cn("flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2", r.me && "bg-secondary ring-2 ring-primary/40")}>
          <span className="w-7 shrink-0 text-center font-display font-semibold tabular-nums text-muted-foreground">{r.rank}</span>
          <Avatar name={r.name} />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate font-semibold">
              {r.name}
              {r.me ? " (you)" : ""}
            </span>
            <span className="block truncate text-sm text-muted-foreground">
              {[r.course, r.mocks && r.mocks > 1 ? `average of ${r.mocks} mocks` : null].filter(Boolean).join(" · ")}
            </span>
          </span>
          <span className="font-display text-lg font-semibold tabular-nums">{r.score}</span>
        </li>
      ))}
    </ol>
  );
}

const PLACES = [
  { order: "order-2", step: "h-34 pb-6 lg:h-42 bg-linear-to-b from-gold to-gold-edge text-gold-ink", avatar: "size-20 text-2xl lg:size-24 lg:text-3xl ring-4 ring-gold shadow-[0_0_32px_rgb(251_191_36/0.55)]" },
  { order: "order-1", step: "h-26 pb-6 lg:h-34 bg-linear-to-b from-white to-muted text-foreground", avatar: "size-14 text-base lg:size-18 lg:text-xl ring-4 ring-white/80" },
  { order: "order-3", step: "h-22 pb-6 lg:h-30 bg-linear-to-b from-flame-soft to-[#FDBA74] text-[#7C2D12]", avatar: "size-14 text-base lg:size-18 lg:text-xl ring-4 ring-[#FDBA74]" },
];

/** The top three on a dark green background. All three places always show, so an empty board invites. */
export function Podium({ rows }: { rows: Row[] }) {
  return (
    <ol className="flex items-end gap-2 text-center text-white">
      {PLACES.map((place, i) => {
        const r = rows[i];
        return (
          <li key={i} className={cn("flex min-w-0 flex-1 flex-col items-center motion-safe:animate-rise", place.order)} style={{ animationDelay: `${[240, 120, 0][i]}ms` }}>
            {i === 0 ? <Crown aria-hidden className="mb-1 size-7 fill-gold text-gold" /> : null}
            {r ? (
              <Avatar name={r.name} className={place.avatar} />
            ) : (
              <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full border-2 border-dashed border-white/45 font-display font-semibold text-white/70", i === 0 ? "size-20 text-2xl lg:size-24" : "size-14 text-lg lg:size-18")}>
                ?
              </span>
            )}
            <p className={cn("mt-2 w-full truncate px-0.5 font-display font-semibold leading-5 lg:text-lg", !r && "text-white/70")}>{r ? r.name : "Open"}</p>
            <p className="line-clamp-2 h-8 w-full px-0.5 text-xs leading-4 text-white/70">{r?.course}</p>
            <div className={cn("mt-2 flex w-full flex-col items-center justify-center rounded-t-2xl border-t-4 border-white/60 font-display font-semibold shadow-lg shadow-black/20", place.step)}>
              <span className={cn("leading-none tabular-nums", i === 0 ? "text-3xl" : "text-2xl")}>{r ? r.score : "–"}</span>
              <span className="mt-1 text-xs">{["1st", "2nd", "3rd"][i]}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
