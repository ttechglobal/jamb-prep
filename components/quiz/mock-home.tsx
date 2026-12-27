"use client";

import Link from "next/link";
import { Loader2, Play, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { ComeBack, MonthSwitch, NextMock, Places } from "@/components/quiz/leaderboard";
import { Podium, useMockMonth } from "@/components/quiz/mock-board";
import { ShareScoreCard, ShareSheet } from "@/components/quiz/score-card";
import { buttonVariants } from "@/components/ui/button";
import { MONTHLY_MOCKS, dayName, monthName, monthlyMock, nextMock, openedMonths } from "@/lib/quiz/monthly";

/** Today's date is only known in the browser. */
export function useMockDates() {
  const [dates, setDates] = useState<{ current: ReturnType<typeof monthlyMock>; next: ReturnType<typeof nextMock>; months: string[]; hoursLeft: number } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      const current = monthlyMock();
      const hoursLeft = Math.max(1, Math.ceil((Date.parse(`${current.closes}T22:00:00+01:00`) - Date.now()) / 3_600_000));
      setDates({ current, next: nextMock(), months: openedMonths(), hoursLeft });
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  return dates;
}

export const timeLeft = (hours: number) => (hours > 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h left` : `${hours}h left`);

/** The public leaderboard page: the month asked for, or the latest one. */
export function MockHome({ month: asked }: { month?: string }) {
  const dates = useMockDates();
  const month = dates ? (asked ?? dates.months[0] ?? dates.current.opens.slice(0, 7)) : null;
  // A month that has not opened has nothing to fetch.
  const locked = !!month && !!dates && !dates.months.includes(month);
  const { data, failed } = useMockMonth(locked ? null : month);

  if (!dates || !month) {
    return (
      <div className="grid min-h-dvh place-items-center bg-brand-deep">
        <Loader2 className="size-7 animate-spin text-white" aria-label="Loading" />
      </div>
    );
  }

  const { current, next, months, hoursLeft } = dates;
  const open = current.state === "open" && current.opens.startsWith(month);
  // Past its close but still open to take.
  const late = current.state === "late";
  const me = data?.me ?? null;
  const top = data?.rows[0]?.score ?? null;
  // A month is not final while a mock in it is still to come, or can still be taken.
  const final = !open && !(late && current.opens.startsWith(month)) && !(next && next.opens.startsWith(month));

  const opening = MONTHLY_MOCKS.find((m) => m.opens.startsWith(month))!.opens;
  const words = locked ? `The next JAMB Prep mocks are in ${monthName(month)}. Get ready:` : open ? `The JAMB Prep ${monthName(month)} mock is on. See the leaderboard and take it:` : late ? `Missed the JAMB Prep ${current.title}? You can still take it:` : `JAMB Prep ${monthName(month)} mock leaderboard:`;
  const advice = me && next ? `${me.score >= 280 ? "Brilliant. Defend your place" : me.score >= 200 ? "Good. Aim higher" : "You can do better"} on ${dayName(next.opens)}.` : null;

  const card = me ? { title: `${monthName(month)} mock`, name: me.name, course: me.course, score: me.score, rank: me.rank } : null;
  const action =
    current.state === "open" || late ? (
      <Link href={`/quiz/${current.code}`} className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
        <Play className="fill-current" aria-hidden /> {locked || late ? `Take the ${current.title}` : top ? `Beat ${top}: take the mock` : "Take the mock"}
      </Link>
    ) : (
      <Link href="/start" className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
        Practise for the next mock
      </Link>
    );
  // Under the podium on a laptop, pinned to the bottom on a phone.
  const yours = card ? (
    <div className="space-y-2">
      {advice ? <p className="text-center text-sm font-semibold text-primary">{advice}</p> : null}
      <div className="flex items-center gap-3">
        <span className="grid h-12 min-w-12 place-items-center rounded-xl bg-brand-deep px-2 font-display font-semibold text-white">#{card.rank}</span>
        <p className="min-w-0 flex-1 leading-tight">
          <span className="block font-display text-2xl font-semibold tabular-nums">{card.score}</span>
          <span className="block truncate text-sm text-muted-foreground">{me!.gap ? `${me!.gap} to move up` : "Top of the board"}</span>
        </p>
        <ShareScoreCard compact data={card} path={`/mock/${month}`} />
      </div>
    </div>
  ) : (
    action
  );

  return (
    <div className="min-h-dvh pb-32 lg:pb-12">
      <div className="bg-brand-deep text-white">
        <header className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4">
          <Logo tone="light" />
          <ShareSheet
            card={card}
            path={`/mock/${month}`}
            message={card ? undefined : words}
            trigger={(show) => (
              <button type="button" onClick={show} className="inline-flex h-11 items-center gap-2 rounded-full border border-white/30 px-4 font-display font-semibold hover:bg-white/10">
                <Share2 className="size-4" aria-hidden />
                Share
              </button>
            )}
          />
        </header>
      </div>

      <main className="mx-auto max-w-xl lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:items-start lg:gap-6 lg:px-4 lg:pt-6">
        <div className="lg:sticky lg:top-6">
          <div className="-mt-px bg-brand-deep px-4 text-white lg:mt-0 lg:rounded-t-3xl lg:px-6 lg:pt-5">
            <MonthSwitch month={month} opened={months} />
            <div className="pt-5 text-center">
              <h1 className="text-3xl font-semibold leading-none">Leaderboard</h1>
              <p className="mt-2 flex items-center justify-center gap-2 text-sm font-semibold text-white/85">
                {open ? <span aria-hidden className="size-2 rounded-full bg-brand-bright motion-safe:animate-pulse" /> : null}
                {monthName(month)} mock · {locked ? `opens ${dayName(opening)}` : open ? timeLeft(hoursLeft) : final ? "final" : next ? `next ${dayName(next.opens)}` : "open"}
              </p>
            </div>
            <div className="pt-5">
              <Podium rows={data?.rows ?? []} />
            </div>
          </div>
          <div className="relative -mt-6 hidden rounded-3xl border bg-card p-4 lg:block">{yours}</div>
        </div>

        <div className="relative -mt-6 lg:mt-0">
          <section aria-label="Places" className="rounded-t-3xl bg-card p-3 lg:rounded-3xl lg:border lg:p-4">
            {locked ? <ComeBack month={month} /> : <Places key={month} data={data} failed={failed} />}
          </section>
          {next && !locked && (me || current.state !== "open") ? (
            <div className="px-3 pt-3 lg:px-0">
              <NextMock opens={next.opens} />
            </div>
          ) : null}
          {(current.state === "open" || late ? current : next)?.oneFree ? (
            <p className="px-3 pt-3 text-center text-sm text-muted-foreground lg:px-0">Your first mock is free. After that, get Premium or invite 2 friends.</p>
          ) : null}
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgb(0_0_0/0.08)] lg:hidden">
        <div className="mx-auto max-w-xl">{yours}</div>
      </div>
    </div>
  );
}
