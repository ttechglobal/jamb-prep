"use client";

import Link from "next/link";
import { ArrowLeft, ChevronRight, Loader2, Play, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { ComeBack, MonthSwitch, NextMock, Places } from "@/components/quiz/leaderboard";
import { Podium, useMockMonth } from "@/components/quiz/mock-board";
import { timeLeft, useMockDates } from "@/components/quiz/mock-home";
import { ShareScoreCard } from "@/components/quiz/score-card";
import { buttonVariants } from "@/components/ui/button";
import { SUBJECTS } from "@/lib/catalog";
import { type MyMock, myMocks } from "@/lib/quiz/month";
import { dayName } from "@/lib/quiz/monthly";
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
              <Link href={`/community/${m.code}`} className="block rounded-2xl border p-3 hover:bg-muted">
                <span className="flex justify-between gap-2 text-sm">
                  <span className="font-semibold">{m.title}</span>
                  <span className="font-display font-semibold tabular-nums">{m.score}</span>
                </span>
                <span aria-hidden className="mt-1 block h-2.5 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(m.score / 4, 2)}%` }} />
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  #{m.rank} of {m.finishers} · {m.correct} of {m.total} right · {Math.round(m.durationSec / 60)} min
                  {m.left ? ` · left the page ${m.left} ${m.left === 1 ? "time" : "times"}` : ""}
                </span>
                <span className="mt-2 flex items-center gap-1 text-sm font-semibold text-primary">
                  See answers <ChevronRight className="size-4" aria-hidden />
                </span>
              </Link>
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

      <ShareScoreCard path={`/mock/${latest.opensAt ? latest.opensAt.slice(0, 7) : ""}`} data={{ title: latest.title, name: latest.name, course: latest.course, score: latest.score, rank: latest.rank }} />
    </>
  );
}

/** Monthly mock inside the app: what is on, then the leaderboard or your own scores. */
export function MockHub() {
  const dates = useMockDates();
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<"board" | "mine">("board");
  const month = dates ? (picked ?? dates.months[0] ?? dates.current.opens.slice(0, 7)) : null;
  const locked = !!month && !!dates && !dates.months.includes(month);
  const { data, failed } = useMockMonth(locked ? null : month);
  const [mocks, setMocks] = useState<MyMock[] | null>(null);
  const [mocksFailed, setMocksFailed] = useState(false);

  useEffect(() => {
    currentSession()
      .then((session) => (session ? myMocks() : []))
      .then(setMocks, () => setMocksFailed(true));
  }, []);

  if (!dates || !month) return <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" aria-label="Loading" />;

  const { current, next, months, hoursLeft } = dates;
  const taken = mocks?.some((m) => m.code === current.code);
  const open = current.state === "open";
  const late = current.state === "late";

  const action = (
    <Link href={open || late || taken ? `/community/${current.code}` : "/practice"} className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
      {(open || late) && !taken ? <Play className="fill-current" aria-hidden /> : null}
      {taken ? "See my result" : open || late ? "Take the JAMB mock" : "Practise for the next mock"}
    </Link>
  );

  return (
    // On a phone the page is on its own: no app bars, a way back, and the one button pinned to the bottom.
    <div className="space-y-3">
      <Link href="/practice" className="-mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Practice
      </Link>
      <header className="flex max-w-xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold leading-tight">Monthly mock</h1>
          <p className="text-sm text-muted-foreground">
            {open ? `${current.title} is live · ${timeLeft(hoursLeft)}` : late && !taken ? `You can still take the ${current.title}` : next ? `Next: ${dayName(next.opens)}` : `${current.title} has closed`}
          </p>
        </div>
        <div className="shrink-0 max-sm:hidden">{action}</div>
      </header>

      <div role="tablist" aria-label="Monthly mock" className="grid max-w-xl grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
        {(
          [
            ["board", "Leaderboard"],
            ["mine", "My scores"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn("h-11 rounded-xl font-display font-semibold", tab === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "board" ? (
        <section aria-label="Leaderboard" className="lg:grid lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:items-start lg:gap-5">
          <div className="lg:sticky lg:top-6">
            <div className="rounded-t-3xl bg-brand-deep px-3 pt-3">
              <MonthSwitch month={month} opened={months} onPick={setPicked} />
              <div className="pt-5">
                <Podium rows={data?.rows ?? []} />
              </div>
            </div>
            <div className="relative -mt-6 hidden rounded-3xl border bg-card p-3 lg:block">
              <Link href={`/mock/${month}`} className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}>
                <Share2 aria-hidden /> Open the page to share
              </Link>
            </div>
          </div>
          <div className="relative -mt-6 space-y-3 lg:mt-0">
            <div className="rounded-3xl border border-border bg-card p-3">
              {locked ? <ComeBack month={month} /> : <Places key={month} data={data} failed={failed} />}
            </div>
            {next && !locked && (taken || !open) ? <NextMock opens={next.opens} /> : null}
          </div>
          <Link href={`/mock/${month}`} className={buttonVariants({ variant: "outline", size: "lg", className: "mt-3 w-full lg:hidden" })}>
            <Share2 aria-hidden /> Open the page to share
          </Link>
        </section>
      ) : (
        <div className="max-w-xl space-y-3">
          {mocks?.length ? <Mine mocks={mocks} /> : null}
          {mocks && !mocks.length ? <p className="game-card p-4 text-sm">Your scores, speed and topics to work on appear here after your first mock.</p> : null}
          {next && (taken || !open) ? <NextMock opens={next.opens} /> : null}
          {!mocks && !mocksFailed ? <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" aria-label="Loading" /> : null}
          {mocksFailed ? <p className="game-card p-4 text-sm">Couldn&apos;t load your mocks. Refresh to try again.</p> : null}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgb(0_0_0/0.08)] sm:hidden">
        {action}
      </div>
    </div>
  );
}
