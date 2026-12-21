"use client";

import Link from "next/link";
import { ArrowRight, Check, ChevronRight, Loader2, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { Accuracy, BAR, RANGES, SUBJECT_MIN, WEAK, level, loadAnalytics, percent, type Analytics, type Days, type Range, type Tally, type Topic } from "@/components/progress/accuracy";
import { FreePlanLine } from "@/components/premium/free-line";
import { Button, buttonVariants } from "@/components/ui/button";
import { useReadData, finishedCount, lessonCount } from "@/hooks/use-read-data";
import { useStartSession } from "@/hooks/use-start-session";
import { trackSection } from "@/lib/analytics";
import { useAppState } from "@/lib/app-state";
import { MINUTE, cached } from "@/lib/cache";
import { SUBJECTS } from "@/lib/catalog";
import { subjectPractice, quickFive } from "@/lib/engine/presets";
import { liveStreak } from "@/lib/game/rules";
import { dayKey, formatMinutes, readLog } from "@/lib/study/focus-log";
import { getLastRead, type LastRead } from "@/lib/read/last";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/**
 * Progress, in its own tab. Design and rules: ../jambprep-design/progress/SPEC.md ("Redesign"). The score is an
 * estimate: each subject's percent correct over the chosen days counts as that subject's mark out of 100.
 */
const SCORE_OUT_OF = 400;
const PRACTICE_COUNT = 10;

type Day = { day: string; questions: number };
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const parse = (day: string) => new Date(`${day}T00:00:00Z`);
const addDays = (day: string, n: number) => new Date(parse(day).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const mondayOf = (day: string) => addDays(day, -((parse(day).getUTCDay() + 6) % 7));

const sub = (a: Tally, b: Tally | undefined): Tally => ({ answered: a.answered - (b?.answered ?? 0), correct: a.correct - (b?.correct ?? 0) });

export function ProgressHome() {
  const { profile, progress } = useAppState();
  const [days, setDays] = useState<Days>(7);
  const [data, setData] = useState<Analytics | null>(null);
  const [activity, setActivity] = useState<Day[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    trackSection("progress");
    let live = true;
    loadAnalytics()
      .then((d) => live && setData(d))
      .catch(() => live && setFailed(true));
    cached("user:activity", 5 * MINUTE, async () => {
      const { data, error } = await supabase().rpc("get_activity", { p_days: 30 });
      if (error || !Array.isArray(data)) throw error ?? new Error("activity");
      return data as Day[];
    })
      .then((d) => live && setActivity(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (!profile) return null;
  const range = data?.[`${days}`];

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">My progress</h1>

      <div role="group" aria-label="Time range" className="flex gap-2">
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={days === r}
            onClick={() => setDays(r)}
            className={cn(
              "h-11 flex-1 rounded-xl border-2 font-display text-sm font-semibold transition-colors",
              days === r ? "border-primary bg-secondary text-secondary-foreground" : "border-border bg-card text-muted-foreground",
            )}
          >
            {r} days
          </button>
        ))}
      </div>

      {failed ? (
        <div className="game-card p-4 text-center">
          <p className="font-semibold">Your numbers did not load.</p>
          <Button variant="outline" size="lg" className="mt-2" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      ) : !range ? (
        <div className="grid place-items-center py-10 text-muted-foreground" aria-busy="true">
          <Loader2 className="size-7 animate-spin" aria-hidden />
        </div>
      ) : (
        <>
          {range.answered === 0 ? (
            <div className="game-card p-5 text-center">
              <p className="font-display text-lg font-semibold">Nothing in the last {days} days</p>
              <p className="mt-1 text-sm text-muted-foreground">Answer a few questions and your estimate shows here.</p>
              <Link href="/practice" className={buttonVariants({ size: "lg", className: "mt-3" })}>
                Start practising
              </Link>
            </div>
          ) : (
            <>
              <Estimate data={data!} days={days} subjectIds={profile.subjectIds} targets={profile.subjectTargets} />
              <WeekCard activity={activity} streak={liveStreak(progress)} week={data!["7"]} />
              <NextCard range={range} subjectIds={profile.subjectIds} />
              <Subjects data={data!} days={days} subjectIds={profile.subjectIds} />
            </>
          )}
          <Reading />
          <FreePlanLine />
          <details className="game-card p-4">
            <summary className="min-h-11 cursor-pointer font-display text-lg font-semibold">All topics, strongest and weakest</summary>
            <div className="mt-3">
              <Accuracy />
            </div>
          </details>
        </>
      )}
    </div>
  );
}

/** Marks for each subject, or null when a subject has too few answers to judge. */
function marks(r: { subjects: (Tally & { subjectId: string })[] }, subjectIds: string[]) {
  const out: Record<string, number | null> = {};
  for (const id of subjectIds) {
    const t = r.subjects.find((s) => s.subjectId === id);
    out[id] = t && t.answered >= SUBJECT_MIN ? percent(t) : null;
  }
  return out;
}

function Estimate({ data, days, subjectIds, targets }: { data: Analytics; days: Days; subjectIds: string[]; targets: Record<string, number> }) {
  const now = marks(data[`${days}`], subjectIds);
  const missing = subjectIds.filter((id) => now[id] === null);
  const target = subjectIds.every((id) => typeof targets[id] === "number") ? subjectIds.reduce((s, id) => s + targets[id], 0) : null;

  // Last week = the 14 days minus the latest 7. Only shown on the 7-day view, and only when both weeks can be judged.
  let change: number | null = null;
  if (days === 7 && missing.length === 0) {
    const prev = marks({ subjects: data["14"].subjects.map((s) => ({ subjectId: s.subjectId, ...sub(s, data["7"].subjects.find((x) => x.subjectId === s.subjectId)) })) }, subjectIds);
    if (subjectIds.every((id) => prev[id] !== null)) change = subjectIds.reduce((s, id) => s + (now[id] ?? 0), 0) - subjectIds.reduce((s, id) => s + (prev[id] ?? 0), 0);
  }

  if (missing.length > 0) {
    return (
      <section aria-label="Your estimated score" className="rounded-3xl border-b-[6px] border-black/30 bg-brand-deep p-5 text-white">
        <p className="text-sm text-white/85">Your estimated UTME score</p>
        <p className="mt-1 font-display text-xl font-semibold leading-snug">Practise a little more to see it</p>
        <p className="mt-1 text-sm text-white/80">
          It needs at least {SUBJECT_MIN} answers in each of your subjects. Still needed:{" "}
          {missing.map((id) => SUBJECTS.find((s) => s.id === id)?.shortName ?? id).join(", ")}.
        </p>
      </section>
    );
  }

  const score = subjectIds.reduce((s, id) => s + (now[id] ?? 0), 0);
  return (
    <section aria-label="Your estimated score" className="rounded-3xl border-b-[6px] border-black/30 bg-brand-deep p-5 text-white">
      <p className="text-sm text-white/85">If you sat JAMB today, about</p>
      <p className="flex items-baseline gap-2">
        <span className="font-display text-6xl font-semibold leading-none">{score}</span>
        <span className="font-display text-xl text-white/85">out of {SCORE_OUT_OF}</span>
      </p>
      <div className="relative mt-4">
        <div className="h-3 overflow-hidden rounded-full bg-white/20" role="img" aria-label={`${score} of ${SCORE_OUT_OF}${target ? `, target ${target}` : ""}`}>
          <div className="h-full rounded-full bg-gold" style={{ width: `${(score / SCORE_OUT_OF) * 100}%` }} />
        </div>
        {target ? <div aria-hidden className="absolute -top-1.5 h-6 w-[3px] rounded bg-white" style={{ left: `${(target / SCORE_OUT_OF) * 100}%` }} /> : null}
      </div>
      <div className="mt-2 flex justify-between gap-3 text-sm">
        <span className="text-white/85">
          {change === null ? "" : change === 0 ? "Same as last week" : `${change > 0 ? "Up" : "Down"} ${Math.abs(change)} on last week`}
        </span>
        {target ? <span className="font-semibold">Your target {target}</span> : null}
      </div>
      <p className="mt-3 border-t border-white/25 pt-2 text-xs text-white/80">
        An estimate from the {data[`${days}`].answered} questions you answered in these {days} days. It gets sharper as you practise.
      </p>
    </section>
  );
}

function WeekCard({ activity, streak, week }: { activity: Day[] | null; streak: number; week: Range }) {
  const info = useMemo(() => {
    if (!activity || activity.length === 0) return null;
    const today = activity[activity.length - 1].day;
    const monday = mondayOf(today);
    const byDay = new Map(activity.map((d) => [d.day, d.questions]));
    const cells = WEEKDAYS.map((label, i) => {
      const day = addDays(monday, i);
      return { label, state: day === today ? "today" : day > today ? "future" : (byDay.get(day) ?? 0) > 0 ? "done" : "missed" } as const;
    });
    const questions = cells.reduce((s, _, i) => s + (byDay.get(addDays(monday, i)) ?? 0), 0);
    const today_ = (byDay.get(today) ?? 0) > 0;
    return { cells: cells.map((c) => (c.state === "today" && today_ ? { ...c, state: "done" as const } : c)), questions };
  }, [activity]);
  // Time on the study timer, kept on this device, from Monday to today.
  const [studied, setStudied] = useState(0);
  useEffect(() => {
    const log = readLog();
    const d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    let total = 0;
    for (let i = 0; i < 7 && d <= new Date(); i++, d.setDate(d.getDate() + 1)) total += log[dayKey(d)] ?? 0;
    // The log lives on this device, so it is only readable in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStudied(total);
  }, []);
  if (!info) return null;
  const active = info.cells.filter((c) => c.state === "done").length;
  return (
    <section aria-labelledby="week-title" className="game-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="week-title" className="font-display text-lg font-semibold">
          This week
        </h2>
        {streak > 0 ? <span className="rounded-full bg-flame-soft px-3 py-1 text-sm font-semibold text-flame">Streak {streak} {streak === 1 ? "day" : "days"}</span> : null}
      </div>
      <ul className="mt-3 flex justify-between" aria-label="Days practised this week">
        {info.cells.map((c, i) => (
          <li key={i} className="flex flex-col items-center gap-1">
            <span
              className={cn(
                "grid size-9 place-items-center rounded-full border-2 font-display",
                c.state === "done" && "border-primary-edge bg-primary text-primary-foreground",
                c.state === "today" && "border-dashed border-primary bg-card",
                (c.state === "missed" || c.state === "future") && "border-muted bg-muted",
              )}
            >
              {c.state === "done" ? <Check className="size-4" strokeWidth={3} aria-label="Practised" /> : null}
            </span>
            <span className="text-xs font-bold text-muted-foreground">{c.label}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        {(
          [
            [String(info.questions), "questions"],
            [`${active} of 7`, "days"],
            [week.answered > 0 ? `${percent(week)}%` : "–", "correct"],
          ] as const
        ).map(([v, l]) => (
          <div key={l}>
            <dd className="font-display text-2xl font-semibold leading-none">{v}</dd>
            <dt className="mt-1 text-xs text-muted-foreground">{l}</dt>
          </div>
        ))}
      </dl>
      <p className="mt-3 border-t pt-3 text-center text-sm text-muted-foreground">
        Time studied this week: <span className="font-semibold text-foreground">{studied > 0 ? formatMinutes(studied) : "none yet"}</span>
      </p>
    </section>
  );
}

/** One thing to do next: the weakest topic, else a subject not yet tried, else Quick Five. */
function NextCard({ range, subjectIds }: { range: Range; subjectIds: string[] }) {
  const { start, starting } = useStartSession();
  const weakest = [...range.topics].filter((t) => level(percent(t)) === "weak").sort((a, b) => percent(a) - percent(b) || b.answered - a.answered)[0] as Topic | undefined;
  const untried = subjectIds.find((id) => !(range.subjects.find((s) => s.subjectId === id)?.answered));
  const name = (id: string) => SUBJECTS.find((s) => s.id === id)?.name ?? "";

  let title: string, line: string, go: () => void, cta: string;
  if (weakest) {
    title = weakest.name;
    line = `${name(weakest.subjectId)}. You got ${percent(weakest)}% of ${weakest.answered} questions. It is your quickest way to add marks.`;
    cta = `Practise ${PRACTICE_COUNT} questions`;
    go = () => start(subjectPractice(weakest.subjectId, weakest.topicId, PRACTICE_COUNT));
  } else if (untried) {
    title = name(untried);
    line = "You have not practised this subject yet. Five questions is a good start.";
    cta = "Quick Five";
    go = () => start(quickFive([untried]));
  } else {
    return null;
  }
  return (
    <section aria-labelledby="next-title" className="rounded-3xl border-2 border-gold-edge/30 border-b-[5px] bg-gold-soft p-4 text-gold-ink">
      <p id="next-title" className="font-display text-sm font-semibold tracking-wide">
        DO THIS NEXT
      </p>
      <p className="mt-1 font-display text-2xl font-semibold leading-tight">{title}</p>
      <p className="mt-1 text-sm">{line}</p>
      <Button size="xl" className="mt-3 w-full" disabled={starting} onClick={go}>
        {starting ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {cta}
      </Button>
    </section>
  );
}

function Subjects({ data, days, subjectIds }: { data: Analytics; days: Days; subjectIds: string[] }) {
  const range = data[`${days}`];
  const now = marks(range, subjectIds);
  const prev =
    days === 7
      ? marks({ subjects: data["14"].subjects.map((s) => ({ subjectId: s.subjectId, ...sub(s, data["7"].subjects.find((x) => x.subjectId === s.subjectId)) })) }, subjectIds)
      : null;
  const judged = subjectIds.filter((id) => now[id] !== null);
  const lowest = judged.length > 1 ? judged.reduce((a, b) => ((now[a] ?? 100) <= (now[b] ?? 100) ? a : b)) : null;

  return (
    <section aria-labelledby="subjects-title" className="game-card p-4">
      <h2 id="subjects-title" className="font-display text-lg font-semibold">
        Your subjects
      </h2>
      <ul className="mt-2 flex flex-col">
        {subjectIds.map((id) => {
          const t = range.subjects.find((s) => s.subjectId === id);
          const p = now[id];
          const before = prev?.[id] ?? null;
          const diff = p !== null && before !== null ? p - before : null;
          return (
            <li key={id} className="border-t-2 py-3 first:border-t-0">
              <Link href={`/progress/${id}`} className="flex min-h-11 items-center gap-3" aria-label={`${SUBJECTS.find((s) => s.id === id)?.name}, topic by topic`}>
                <SubjectIcon id={id} className="size-9 rounded-lg" iconClassName="size-4" />
                <p className="min-w-0 flex-1 truncate font-semibold">
                  {SUBJECTS.find((s) => s.id === id)?.name}
                  {id === lowest && (p ?? 100) < WEAK ? <span className="ml-2 rounded-full bg-gold-soft px-2 py-0.5 align-middle text-xs font-bold text-gold-ink">Work on this</span> : null}
                </p>
                <span className="font-display text-xl font-semibold">{p === null ? (t?.answered ? "–" : "Not tried") : `${p}%`}</span>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </Link>
              <div aria-hidden className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
                {p === null ? null : <div className={cn("h-full rounded-full", BAR[level(p)])} style={{ width: `${Math.max(p, 3)}%` }} />}
              </div>
              <p className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {t?.answered ?? 0} {t?.answered === 1 ? "question" : "questions"}
                  {p === null && t?.answered ? `. ${SUBJECT_MIN} needed to show a percent` : ""}
                </span>
                {diff === null ? null : (
                  <span className="inline-flex items-center gap-1 font-bold">
                    {diff > 0 ? <TrendingUp className="size-3.5 text-primary" aria-hidden /> : diff < 0 ? <TrendingDown className="size-3.5 text-gold-ink" aria-hidden /> : <Minus className="size-3.5" aria-hidden />}
                    {diff === 0 ? "same" : `${diff > 0 ? "+" : ""}${diff}`} on last week
                  </span>
                )}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Reading() {
  const { subjects, done, mine, catalogue } = useReadData();
  const { isGuest } = useAppState();
  const [last, setLast] = useState<LastRead | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the last lesson is kept in the browser
    setLast(getLastRead());
  }, []);
  if (isGuest || !catalogue) return null;
  const yours = subjects.filter((s) => mine.includes(s.subjectId ?? ""));
  const total = yours.reduce((n, s) => n + lessonCount(s), 0);
  const finished = yours.reduce((n, s) => n + finishedCount(s, done), 0);
  if (total === 0) return null;
  return (
    <section aria-labelledby="reading-title" className="game-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="reading-title" className="font-display text-lg font-semibold">
          Reading
        </h2>
        <Link href="/read" className="inline-flex min-h-11 items-center font-display text-sm font-semibold text-sky hover:underline">
          All lessons
        </Link>
      </div>
      <p className="text-sm text-muted-foreground">
        You have finished <b className="text-foreground">{finished}</b> of {total} lessons in your subjects.
      </p>
      <div aria-hidden className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-sky" style={{ width: `${Math.max((finished / total) * 100, finished ? 3 : 0)}%` }} />
      </div>
      {last ? (
        <Link href={`/read/${last.id}`} className="mt-3 flex items-center gap-3 border-t-2 pt-3">
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold tracking-wide text-muted-foreground">PICK UP WHERE YOU STOPPED</span>
            <span className="block truncate font-semibold">{last.title}</span>
          </span>
          <ArrowRight className="size-5 text-muted-foreground" aria-hidden />
        </Link>
      ) : null}
    </section>
  );
}
