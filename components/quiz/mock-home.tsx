"use client";

import Link from "next/link";
import { Loader2, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { ShareQuiz } from "@/components/quiz/invite";
import { MockBoard, Podium, useMockMonth } from "@/components/quiz/mock-board";
import { buttonVariants } from "@/components/ui/button";
import { dayName, monthName, monthlyMock, nextMock, openedMonths } from "@/lib/quiz/monthly";

/** Today's date is only known in the browser. */
export function useMockDates() {
  const [dates, setDates] = useState<{ current: ReturnType<typeof monthlyMock>; next: ReturnType<typeof nextMock>; months: string[] } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setDates({ current: monthlyMock(), next: nextMock(), months: openedMonths() }), 0);
    return () => clearTimeout(timer);
  }, []);
  return dates;
}

/** The public top scorers page: the month asked for, or the latest one. */
export function MockHome({ month: asked }: { month?: string }) {
  const dates = useMockDates();
  const month = dates ? (asked ?? dates.months[0] ?? dates.current.opens.slice(0, 7)) : null;
  const { data, failed } = useMockMonth(month);

  if (!dates || !month) return <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" aria-label="Loading" />;

  const { current, next, months } = dates;
  const open = current.state === "open" && current.opens.startsWith(month);
  const top = data?.rows[0]?.score ?? null;

  return (
    <div className="space-y-3">
      <header className="rounded-3xl bg-brand-deep px-4 pt-5 text-center text-white">
        <p className="font-display text-sm font-semibold text-gold">JAMB Prep mock, {monthName(month)}</p>
        <h1 className="mt-0.5 text-3xl font-semibold">Top scorers</h1>
        {data?.rows.length ? (
          <div className="mt-5">
            <Podium rows={data.rows} />
          </div>
        ) : (
          <p className="pb-5 pt-2 text-sm text-white/80">{data ? "No scores yet. Be the first." : failed ? "Couldn't load the ranking. Refresh to try again." : "Loading"}</p>
        )}
      </header>

      {data?.takers ? (
        <dl className="game-card grid grid-cols-3 gap-2 p-3 text-center">
          {(
            [
              ["took it", data.takers],
              ["average", data.average],
              ["highest", data.highest],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-display text-xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {data && data.rows.length > 3 ? (
        <section aria-label="Ranking" className="game-card px-4 py-1">
          <MockBoard rows={data.rows.slice(3)} />
        </section>
      ) : null}

      {data?.me ? (
        <p className="game-card border-primary/40 bg-secondary p-4 font-semibold">
          You are #{data.me.rank} with {data.me.score}.{data.me.gap ? ` ${data.me.gap} more ${data.me.gap === 1 ? "point" : "points"} passes the next student.` : " You are at the top."}
        </p>
      ) : null}

      {current.state === "open" && !data?.me ? (
        <Link href={`/quiz/${current.code}`} className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
          <Play className="fill-current" aria-hidden /> {top ? `Can you beat ${top}? Take the mock` : "Take the mock"}
        </Link>
      ) : (
        <Link href="/start" className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
          Practise for the next mock
        </Link>
      )}
      {next ? <p className="text-center text-sm text-muted-foreground">Next mock: {dayName(next.opens)}</p> : null}

      <ShareQuiz
        title="Share this ranking"
        line="Send your friends the top scorers."
        message={open ? `The JAMB Prep ${monthName(month)} mock is on. See the top scorers and take it:` : `Top scorers in the JAMB Prep ${monthName(month)} mock:`}
        link={`${window.location.origin}/mock/${month}`}
      />

      {months.some((m) => m !== month) ? (
        <nav aria-label="Other months" className="game-card p-4">
          <h2 className="text-lg font-semibold">Other months</h2>
          <ul className="mt-1 divide-y">
            {months
              .filter((m) => m !== month)
              .map((m) => (
                <li key={m}>
                  <Link href={`/mock/${m}`} className="flex min-h-11 items-center font-semibold text-primary">
                    {monthName(m)}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
