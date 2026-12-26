"use client";

import Link from "next/link";
import { ChevronRight, Loader2, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { MockBoard, useMockMonth } from "@/components/quiz/mock-board";
import { useMockDates } from "@/components/quiz/mock-home";
import { ShareScoreCard } from "@/components/quiz/score-card";
import { buttonVariants } from "@/components/ui/button";
import { SUBJECTS } from "@/lib/catalog";
import { type MyMock, myMocks } from "@/lib/quiz/month";
import { dayName, monthName } from "@/lib/quiz/monthly";
import { currentSession } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const accuracy = (m: MyMock) => (m.answered ? Math.round((m.correct / m.answered) * 100) : 0);
const pace = (m: MyMock) => (m.answered ? Math.round(m.durationSec / m.answered) : 0);

/** How one figure moved since the mock before. */
function Change({ now, before, better, unit }: { now: number; before?: number; better: "up" | "down"; unit: string }) {
  if (before === undefined || now === before) return null;
  const good = better === "up" ? now > before : now < before;
  return (
    <span className={cn("block text-xs font-semibold", good ? "text-primary" : "text-destructive")}>
      {now > before ? "up" : "down"} {Math.abs(now - before)}
      {unit}
    </span>
  );
}

function Figure({ value, label, children }: { value: string | number; label: string; children?: React.ReactNode }) {
  return (
    <div>
      <p className="font-display text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

function Mine({ mocks }: { mocks: MyMock[] }) {
  const latest = mocks[mocks.length - 1];
  const before = mocks.length > 1 ? mocks[mocks.length - 2] : undefined;
  const weak = latest.topics
    .filter((t) => t.correct / t.total < 0.6)
    .sort((a, b) => a.correct / a.total - b.correct / b.total || b.total - a.total)
    .slice(0, 5);

  return (
    <>
      <section aria-labelledby="mine-title" className="game-card space-y-3 p-4">
        <h2 id="mine-title" className="text-lg font-semibold">How you are doing</h2>
        <div className="grid grid-cols-3 gap-2 text-center">
          <Figure value={latest.score} label="latest score">
            <Change now={latest.score} before={before?.score} better="up" unit="" />
          </Figure>
          <Figure value={`${accuracy(latest)}%`} label="accuracy">
            <Change now={accuracy(latest)} before={before && accuracy(before)} better="up" unit="%" />
          </Figure>
          <Figure value={`${pace(latest)}s`} label="a question">
            <Change now={pace(latest)} before={before && pace(before)} better="down" unit="s" />
          </Figure>
        </div>
        <ol className="space-y-2.5">
          {mocks.map((m) => (
            <li key={m.code}>
              <div className="flex justify-between gap-2 text-sm">
                <span className="font-semibold">{m.title}</span>
                <span className="font-display font-semibold tabular-nums">{m.score}</span>
              </div>
              <div aria-hidden className="mt-1 h-2.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(m.score / 4, 2)}%` }} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                #{m.rank} of {m.finishers} · {m.correct} of {m.total} right · {Math.round(m.durationSec / 60)} min
                {m.left ? ` · left the page ${m.left} ${m.left === 1 ? "time" : "times"}` : ""}
              </p>
            </li>
          ))}
        </ol>
        {mocks.length === 1 ? <p className="text-sm text-muted-foreground">Sit the next mock to see your trend.</p> : null}
      </section>

      {weak.length ? (
        <section aria-labelledby="work-title" className="game-card p-4">
          <h2 id="work-title" className="text-lg font-semibold">Work on these before the next one</h2>
          <ul className="mt-1 divide-y">
            {weak.map((t) => (
              <li key={`${t.subjectId}-${t.topic}`}>
                <Link href={`/progress/${t.subjectId}`} className="flex min-h-14 items-center gap-3 py-2">
                  <SubjectIcon id={t.subjectId} className="size-9" />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block font-semibold">{t.topic}</span>
                    <span className="block text-sm text-muted-foreground">
                      {SUBJECTS.find((s) => s.id === t.subjectId)?.name} · {t.correct} of {t.total} right · read and practise
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ShareScoreCard data={{ title: latest.title, name: latest.name, course: latest.course, score: latest.score, rank: latest.rank }} />
    </>
  );
}

/** Monthly mock inside the app: what is on, how you are doing, and the month's ranking. */
export function MockHub() {
  const dates = useMockDates();
  const month = dates ? (dates.months[0] ?? dates.current.opens.slice(0, 7)) : null;
  const { data, failed } = useMockMonth(month);
  const [mocks, setMocks] = useState<MyMock[] | null>(null);
  const [mocksFailed, setMocksFailed] = useState(false);

  useEffect(() => {
    currentSession()
      .then((session) => (session ? myMocks() : []))
      .then(setMocks, () => setMocksFailed(true));
  }, []);

  if (!dates || !month) return <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" aria-label="Loading" />;

  const { current, next } = dates;
  const taken = mocks?.some((m) => m.code === current.code);

  return (
    <div className="space-y-3">
      <header className="rounded-3xl bg-brand-deep p-5 text-white">
        <p className="font-display text-sm font-semibold text-gold">Monthly mock</p>
        <h1 className="mt-0.5 text-2xl font-semibold text-balance">
          {current.state === "open" ? `${current.title} is live` : current.state === "soon" ? `Next: ${current.title}` : `${current.title} has closed`}
        </h1>
        <p className="mt-1 text-sm text-white/85">
          {current.state === "open"
            ? `Open until ${dayName(current.closes)}, 10pm.`
            : current.state === "soon"
              ? `${dayName(current.opens)}, from 6am.`
              : next
                ? `Next mock: ${dayName(next.opens)}.`
                : "See your answers and how you did."}
        </p>
        <Link href={`/community/${current.code}`} className={buttonVariants({ variant: "gold", size: "xl", className: "mt-4 w-full" })}>
          {current.state === "open" && !taken ? <Play className="fill-current" aria-hidden /> : null}
          {taken ? "See my result" : current.state === "open" ? "Take the mock" : "See details"}
        </Link>
      </header>

      {mocks?.length ? <Mine mocks={mocks} /> : null}
      {mocks && !mocks.length ? <p className="game-card p-4 text-sm">Your scores, speed and topics to work on appear here after your first mock.</p> : null}
      {mocksFailed ? <p className="game-card p-4 text-sm">Couldn&apos;t load your mocks. Refresh to try again.</p> : null}

      <section aria-labelledby="rank-title" className="game-card p-4">
        <h2 id="rank-title" className="text-lg font-semibold">{monthName(month)} top scorers</h2>
        {data?.rows.length ? <MockBoard rows={data.rows.slice(0, 10)} /> : null}
        {!data?.rows.length ? <p className="mt-1 text-sm text-muted-foreground">{data ? "No scores yet." : failed ? "Couldn't load the ranking." : "Loading"}</p> : null}
        <Link href={`/mock/${month}`} className={buttonVariants({ variant: "outline", size: "lg", className: "mt-3 w-full" })}>
          See the full ranking and share it
        </Link>
      </section>
    </div>
  );
}
