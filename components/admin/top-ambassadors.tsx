"use client";

import { useState } from "react";
import { CopyForWhatsApp, medal, PeriodStepper } from "@/components/admin/leaderboard";

export interface Referral {
  /** The ambassador's id. */
  by: string;
  /** The Lagos day the students joined. */
  day: string;
  /** How many joined that day, and how many of them have practised. */
  n: number;
  practised: number;
}

type Span = "week" | "month";

const DAY = 86_400_000;
/** Lagos is UTC+1 all year, so shifting by an hour lets the UTC getters read Lagos dates. */
const LAGOS = 3_600_000;
const TOP = 5;

const fmt = (ms: number, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(ms);
const dayAt = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** A week (Monday to Sunday) or a calendar month, `back` periods before the current one. Times are Lagos clock time. */
function period(span: Span, back: number) {
  const now = new Date(Date.now() + LAGOS);
  if (span === "month") {
    const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1);
    const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back + 1, 1);
    return { start, end, label: fmt(start, { month: "long", year: "numeric" }) };
  }
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = today - ((now.getUTCDay() + 6) % 7) * DAY - back * 7 * DAY;
  const end = start + 7 * DAY;
  const short = { day: "numeric", month: "short" } as const;
  return { start, end, label: `${fmt(start, short)} to ${fmt(end - DAY, short)}` };
}

/** Most sign-ups first. Equal counts share a place (1, 2, 2, 4), and nobody tied for the last place is cut off. */
function rank(referrals: Referral[], names: Record<string, string>, start: number, end: number) {
  const counts = new Map<string, { count: number; practised: number }>();
  for (const r of referrals) {
    const at = dayAt(r.day);
    if (at < start || at >= end || !names[r.by]) continue;
    const c = counts.get(r.by) ?? { count: 0, practised: 0 };
    counts.set(r.by, { count: c.count + r.n, practised: c.practised + r.practised });
  }
  const sorted = [...counts].map(([id, c]) => ({ id, name: names[id], ...c })).sort((a, b) => b.count - a.count || b.practised - a.practised || a.name.localeCompare(b.name));
  return sorted.map((row) => ({ ...row, place: sorted.findIndex((x) => x.count === row.count) + 1 })).filter((row) => row.place <= TOP);
}

const signups = (n: number) => `${n} sign-up${n === 1 ? "" : "s"}`;

/** The announcement as pasted into the ambassadors' group. Asterisks are WhatsApp bold. */
function message(span: Span, label: string, rows: ReturnType<typeof rank>, open: boolean) {
  return [
    `*JAMB Prep: Top Ambassadors of the ${span === "week" ? "Week" : "Month"}*`,
    open ? `${label} (so far)` : label,
    "",
    ...rows.map((r) => `${medal(r.place)} ${r.name}: ${signups(r.count)}`),
    "",
    open ? "Keep sharing your link. There is still time to climb." : "Well done, and thank you for spreading the word!",
  ].join("\n");
}

export function TopAmbassadors({ names, referrals }: { names: Record<string, string>; referrals: Referral[] }) {
  return (
    <aside aria-label="Top ambassadors" className="grid items-start gap-3 md:grid-cols-2 xl:sticky xl:top-4 xl:grid-cols-1">
      <Board span="week" names={names} referrals={referrals} />
      <Board span="month" names={names} referrals={referrals} />
    </aside>
  );
}

function Board({ span, names, referrals }: { span: Span; names: Record<string, string>; referrals: Referral[] }) {
  const [back, setBack] = useState(0);
  const { start, end, label } = period(span, back);
  const rows = rank(referrals, names, start, end);
  const oldest = referrals.length ? dayAt(referrals[0].day) : start;

  return (
    <section className="game-card p-4" aria-label={`Top ambassadors of the ${span}`}>
      <h2 className="text-lg font-semibold leading-tight">Top of the {span}</h2>
      <PeriodStepper span={span} label={label} back={back} canGoBack={start > oldest} onBack={setBack} />

      {rows.length ? (
        <ol className="mt-3 divide-y text-sm">
          {rows.map((r) => (
            <li key={r.id} className="flex items-baseline gap-2 py-1.5">
              <span className="w-5 shrink-0 font-display font-semibold text-muted-foreground">{r.place}</span>
              <span className="min-w-0 flex-1 font-medium">{r.name}</span>
              <span className="text-right">
                <span className="font-semibold">{signups(r.count)}</span>
                <span className="block text-xs text-muted-foreground">{r.practised} practised</span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">No referred sign-ups in this {span}.</p>
      )}

      <CopyForWhatsApp text={message(span, label, rows, back === 0)} disabled={!rows.length} />
    </section>
  );
}
