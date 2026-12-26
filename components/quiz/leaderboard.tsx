"use client";

import Link from "next/link";
import { CalendarDays, ChevronDown, Lock } from "lucide-react";
import { useState } from "react";
import { MockBoard } from "@/components/quiz/mock-board";
import { Button } from "@/components/ui/button";
import type { MockMonth } from "@/lib/quiz/month";
import { MOCK_MONTHS, MONTHLY_MOCKS, monthName } from "@/lib/quiz/monthly";
import { cn } from "@/lib/utils";

/** The parts of the leaderboard shared by the website page and the app. */

const short = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00+01:00`).toLocaleDateString("en-NG", options);

/** Every month of the season, on a dark background. A month not yet open says when it starts. Links without `onPick`. */
export function MonthSwitch({ month, opened, onPick }: { month: string; opened: string[]; onPick?: (month: string) => void }) {
  return (
    <nav aria-label="Month" className="flex gap-1 rounded-2xl bg-black/25 p-1">
      {MOCK_MONTHS.map((m) => {
        const name = short(`${m}-15`, { month: "short" });
        const on = m === month;
        const locked = !opened.includes(m);
        const first = MONTHLY_MOCKS.find((mock) => mock.opens.startsWith(m))!.opens;
        const className = cn(
          "flex h-12 min-w-0 flex-1 flex-col items-center justify-center rounded-xl font-display font-semibold leading-none",
          on ? "bg-white text-brand-deep shadow-md" : locked ? "text-white/65 hover:bg-white/10" : "text-white hover:bg-white/10",
        );
        const label = (
          <>
            {name}
            {locked ? (
              <span className="mt-1 flex items-center gap-1 font-sans text-[0.7rem] font-medium">
                <Lock className="size-3" aria-hidden />
                {short(first, { day: "numeric", month: "short" })}
              </span>
            ) : null}
          </>
        );
        return onPick ? (
          <button key={m} type="button" aria-pressed={on} onClick={() => onPick(m)} className={className}>
            {label}
          </button>
        ) : (
          <Link key={m} href={`/mock/${m}`} aria-current={on ? "page" : undefined} className={className}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

const longDay = (date: string) => short(date, { weekday: "long", day: "numeric", month: "long" });

/** What a month that has not opened shows in place of the places. */
export function ComeBack({ month }: { month: string }) {
  const days = MONTHLY_MOCKS.filter((m) => m.opens.startsWith(month)).map((m) => longDay(m.opens));
  return (
    <div className="px-3 py-6 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-gold-soft text-gold-ink">
        <Lock className="size-6" aria-hidden />
      </span>
      <p className="mt-3 font-display text-xl font-semibold">Come back on {days[0]}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {days.length > 1 ? `${monthName(month)} has two mocks: ${days.join(" and ")}.` : `The ${monthName(month)} mock opens then.`} Your name could be at the top.
      </p>
    </div>
  );
}

/** Every mock of the season and where it stands. */
export function SeasonDates({ states }: { states: string[] }) {
  return (
    <section aria-labelledby="season-title" className="rounded-3xl border border-border bg-card p-4">
      <h2 id="season-title" className="flex items-center gap-2 text-lg font-semibold">
        <CalendarDays className="size-5 text-primary" aria-hidden /> Mock dates
      </h2>
      <ul className="mt-1 divide-y">
        {MONTHLY_MOCKS.map((mock, i) => (
          <li key={mock.code} className="flex min-h-12 items-center justify-between gap-3">
            <span className={cn("font-semibold", states[i] === "over" && "text-muted-foreground")}>{longDay(mock.opens)}</span>
            {states[i] === "open" ? (
              <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-sm font-semibold text-primary">Live</span>
            ) : states[i] === "over" ? (
              <span className="text-sm text-muted-foreground">Done</span>
            ) : states.indexOf("soon") === i ? (
              <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-sm font-semibold text-gold-ink">Next</span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Places from 4th: to 10th at first, then more on request. Give it the month as `key` so it starts at 10 again. */
export function Places({ data, failed }: { data: MockMonth | null; failed: boolean }) {
  const [shown, setShown] = useState(10);
  const rows = data?.rows ?? [];
  const me = data?.me ?? null;

  if (rows.length <= 3) {
    return (
      <div className="px-3 py-6 text-center">
        <p className="font-display text-lg font-semibold">
          {!data ? (failed ? "Couldn't load the leaderboard" : "Loading") : rows.length ? "Places from 4th show here" : "The first place is still open"}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{failed ? "Check your connection and refresh." : "Four subjects, 2 hours, scored out of 400."}</p>
      </div>
    );
  }

  return (
    <>
      <p className="flex justify-between px-2 pb-1 text-xs font-semibold text-muted-foreground">
        <span>Place</span>
        <span>Score / 400</span>
      </p>
      <MockBoard rows={rows.slice(3, shown)} />
      {me && me.rank > shown ? (
        <div className="mt-1 border-t border-dashed pt-2">
          <MockBoard rows={[{ ...me, me: true }]} />
        </div>
      ) : null}
      {rows.length > shown ? (
        <Button type="button" variant="outline" size="lg" className="mt-2 w-full" onClick={() => setShown(shown + 20)}>
          View more <ChevronDown aria-hidden />
        </Button>
      ) : null}
    </>
  );
}
