"use client";

import { Check, ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export interface Referral {
  /** The ambassador's id. */
  by: string;
  /** When the student they brought in joined. */
  at: string;
}

type Span = "week" | "month";

const DAY = 86_400_000;
/** Lagos is UTC+1 all year, so shifting by an hour lets the UTC getters read Lagos dates. */
const LAGOS = 3_600_000;
const TOP = 5;
const MEDALS = ["🥇", "🥈", "🥉"];

const fmt = (ms: number, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(ms);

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
  const counts = new Map<string, number>();
  for (const r of referrals) {
    const at = new Date(r.at).getTime() + LAGOS;
    if (at >= start && at < end && names[r.by]) counts.set(r.by, (counts.get(r.by) ?? 0) + 1);
  }
  const sorted = [...counts].map(([id, count]) => ({ id, name: names[id], count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return sorted.map((row) => ({ ...row, place: sorted.findIndex((x) => x.count === row.count) + 1 })).filter((row) => row.place <= TOP);
}

const signups = (n: number) => `${n} sign-up${n === 1 ? "" : "s"}`;

/** The announcement as pasted into the ambassadors' group. Asterisks are WhatsApp bold. */
function message(span: Span, label: string, rows: ReturnType<typeof rank>, open: boolean) {
  return [
    `*JAMB Prep: Top Ambassadors of the ${span === "week" ? "Week" : "Month"}*`,
    open ? `${label} (so far)` : label,
    "",
    ...rows.map((r) => `${MEDALS[r.place - 1] ?? `${r.place}.`} ${r.name}: ${signups(r.count)}`),
    "",
    open ? "Keep sharing your link. There is still time to climb." : "Well done, and thank you for spreading the word!",
  ].join("\n");
}

export function TopAmbassadors({ names, referrals }: { names: Record<string, string>; referrals: Referral[] | null }) {
  return (
    <aside aria-label="Top ambassadors" className="grid items-start gap-3 md:grid-cols-2 xl:sticky xl:top-4 xl:grid-cols-1">
      {referrals ? (
        <>
          <Board span="week" names={names} referrals={referrals} />
          <Board span="month" names={names} referrals={referrals} />
        </>
      ) : (
        <p role="alert" className="text-sm">
          Couldn&apos;t load the rankings. Press Refresh to try again.
        </p>
      )}
    </aside>
  );
}

function Board({ span, names, referrals }: { span: Span; names: Record<string, string>; referrals: Referral[] }) {
  const [back, setBack] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);
  const { start, end, label } = period(span, back);
  const rows = rank(referrals, names, start, end);
  const text = message(span, label, rows, back === 0);
  const oldest = referrals.length ? new Date(referrals[0].at).getTime() + LAGOS : start;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
    } catch {
      toast.error("Couldn't copy. Select the names and copy them by hand.");
    }
  }

  const step = "grid size-9 place-items-center rounded-lg border-2 hover:bg-muted disabled:opacity-40";

  return (
    <section className="game-card p-4" aria-label={`Top ambassadors of the ${span}`}>
      <h2 className="text-lg font-semibold leading-tight">Top of the {span}</h2>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" className={step} disabled={start <= oldest} onClick={() => setBack(back + 1)} aria-label={`Earlier ${span}`}>
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <p className="flex-1 text-center text-sm font-medium">
          {label}
          {back === 0 ? <span className="block text-xs text-muted-foreground">so far</span> : null}
        </p>
        <button type="button" className={step} disabled={back === 0} onClick={() => setBack(back - 1)} aria-label={`Later ${span}`}>
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>

      {rows.length ? (
        <ol className="mt-3 divide-y text-sm">
          {rows.map((r) => (
            <li key={r.id} className="flex items-baseline gap-2 py-1.5">
              <span className="w-5 shrink-0 font-display font-semibold text-muted-foreground">{r.place}</span>
              <span className="min-w-0 flex-1 font-medium">{r.name}</span>
              <span className="font-semibold">{signups(r.count)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">No referred sign-ups in this {span}.</p>
      )}

      <button
        type="button"
        disabled={!rows.length}
        onClick={copy}
        className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground disabled:opacity-50"
      >
        {copied === text ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
        {copied === text ? "Copied" : "Copy for WhatsApp"}
      </button>
    </section>
  );
}
