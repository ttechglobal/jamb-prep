"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { BAR, RANGES, STRONG, WEAK, level, loadAnalytics, percent, SUBJECT_MIN, type Analytics, type Days, type Tally } from "@/components/progress/accuracy";
import { Button, buttonVariants } from "@/components/ui/button";
import { useReadData } from "@/hooks/use-read-data";
import { useStartSession } from "@/hooks/use-start-session";
import { useAppState } from "@/lib/app-state";
import { SUBJECTS } from "@/lib/catalog";
import { MINUTE, cached } from "@/lib/cache";
import { data as source } from "@/lib/data";
import { remembered } from "@/lib/offline/saved";
import { supabase } from "@/lib/supabase/client";
import { subjectPractice, quickFive } from "@/lib/engine/presets";
import { matchTopic } from "@/lib/read/match";
import type { Topic } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * One subject, topic by topic. Design: the "Subject" screen on the canvas, ../jambprep-design/progress/SPEC.md.
 * The six-week line comes from get_my_weekly (one call for this subject, cached).
 */
const PRACTICE_COUNT = 10;
const sub = (a: Tally, b: Tally | undefined): Tally => ({ answered: a.answered - (b?.answered ?? 0), correct: a.correct - (b?.correct ?? 0) });

export function SubjectProgress() {
  const { subject: subjectId } = useParams<{ subject: string }>();
  const router = useRouter();
  const { profile } = useAppState();
  const subject = SUBJECTS.find((s) => s.id === subjectId);
  const [days, setDays] = useState<Days>(30);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [weeks, setWeeks] = useState<Tally[] | null>(null);
  const [failed, setFailed] = useState(false);
  const read = useReadData();
  const { start, starting } = useStartSession();

  useEffect(() => {
    if (!subject) return;
    let live = true;
    loadAnalytics()
      .then((d) => live && setAnalytics(d))
      .catch(() => live && setFailed(true));
    cached(`user:weekly:${subject.id}`, 5 * MINUTE, () =>
      remembered(`weekly:${subject.id}`, async () => {
        const { data, error } = await supabase().rpc("get_my_weekly", { p_subject: subject.id });
        if (error || !Array.isArray(data)) throw error ?? new Error("weekly");
        return data as Tally[];
      }),
    )
      .then((w) => live && setWeeks(w))
      .catch(() => {});
    source
      .listTopics(subject.id)
      .then((t) => live && setTopics(t))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [subject]);

  // Lessons read, per JAMB topic: each lesson is matched to a topic by name, as on the path.
  const lessons = useMemo(() => {
    const out = new Map<string, { total: number; done: number }>();
    if (!topics || !read.catalogue) return out;
    for (const s of read.catalogue.subjects.filter((x) => x.subjectId === subjectId)) {
      for (const t of s.topics) {
        for (const l of t.lessons) {
          const hit = matchTopic(topics, [l.topicTitle, t.title, l.title]);
          if (!hit) continue;
          const cur = out.get(hit.id) ?? { total: 0, done: 0 };
          out.set(hit.id, { total: cur.total + 1, done: cur.done + (read.done.has(l.id) ? 1 : 0) });
        }
      }
    }
    return out;
  }, [topics, read.catalogue, read.done, subjectId]);

  if (!subject) {
    return (
      <div className="mx-auto max-w-xl game-card p-5 text-center">
        <p className="font-semibold">We could not find that subject.</p>
        <Link href="/progress" className={buttonVariants({ size: "lg", className: "mt-3" })}>
          Back to My progress
        </Link>
      </div>
    );
  }

  const range = analytics?.[`${days}`];
  const mine = profile?.subjectIds.includes(subject.id);
  const total = range?.subjects.find((s) => s.subjectId === subject.id);
  const judged = total && total.answered >= SUBJECT_MIN ? percent(total) : null;

  // Change on last week, from the 14-day tally minus the latest 7.
  let change: number | null = null;
  if (analytics && days === 7) {
    const a = analytics["7"].subjects.find((s) => s.subjectId === subject.id);
    const b = analytics["14"].subjects.find((s) => s.subjectId === subject.id);
    const prev = b && a ? sub(b, a) : null;
    if (a && prev && a.answered >= SUBJECT_MIN && prev.answered >= SUBJECT_MIN) change = percent(a) - percent(prev);
  }

  const tallies = new Map((range?.topics ?? []).filter((t) => t.subjectId === subject.id).map((t) => [t.topicId, t]));
  const rows = (topics ?? []).map((t) => ({ topic: t, tally: tallies.get(t.id) ?? null, reading: lessons.get(t.id) ?? null }));
  const withMark = rows.filter((r) => r.tally).sort((a, b) => percent(a.tally!) - percent(b.tally!));
  const groups = [
    { key: "weak", title: "Work on these", tag: `Under ${WEAK}%`, tagClass: "bg-gold-soft text-gold-ink", rows: withMark.filter((r) => level(percent(r.tally!)) === "weak") },
    { key: "middle", title: "Getting there", tag: `${WEAK} to ${STRONG - 1}%`, tagClass: "bg-sky-soft text-sky", rows: withMark.filter((r) => level(percent(r.tally!)) === "middle") },
    { key: "strong", title: "Strong", tag: `${STRONG}% and up`, tagClass: "bg-secondary text-secondary-foreground", rows: withMark.filter((r) => level(percent(r.tally!)) === "strong") },
  ];
  const untried = rows.filter((r) => !r.tally);

  const practise = (topicId: string | null) => start(subjectPractice(subject.id, topicId, PRACTICE_COUNT));
  const readingLine = (r: { total: number; done: number } | null, fallback: string) =>
    !r || r.total === 0 ? fallback : r.done === 0 ? "Not read yet" : `${r.done} of ${r.total} ${r.total === 1 ? "lesson" : "lessons"} read`;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Back to My progress"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/progress"))}
          className="grid size-11 place-items-center rounded-xl border-2 bg-card"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-2xl font-semibold sm:text-3xl">{subject.name}</h1>
      </div>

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
      ) : !range || !topics ? (
        <div className="grid place-items-center py-10 text-muted-foreground" aria-busy="true">
          <Loader2 className="size-7 animate-spin" aria-hidden />
        </div>
      ) : (
        <>
          <section className="game-card p-4" aria-label={`${subject.name} summary`}>
            {total && total.answered > 0 ? (
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="font-display text-5xl font-semibold leading-none">{judged === null ? "–" : `${judged}%`}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {judged === null
                      ? `${total.answered} ${total.answered === 1 ? "question" : "questions"} so far. ${SUBJECT_MIN} are needed to show a percent`
                      : `correct, from ${total.answered} questions in the last ${days} days`}
                  </p>
                </div>
                {change === null || change === 0 ? null : (
                  <span className="rounded-full bg-gold-soft px-3 py-1 text-sm font-bold text-gold-ink">
                    {change > 0 ? "Up" : "Down"} {Math.abs(change)}
                  </span>
                )}
              </div>
            ) : (
              <div>
                <p className="font-display text-xl font-semibold">Not tried in the last {days} days</p>
                <p className="mt-1 text-sm text-muted-foreground">Five questions is a good start.</p>
                <Button size="lg" className="mt-3 w-full" disabled={starting} onClick={() => start(quickFive([subject.id]))}>
                  {starting ? <Loader2 className="animate-spin" aria-hidden /> : null}
                  Quick Five
                </Button>
              </div>
            )}
            {weeks ? <WeeklyLine weeks={weeks} /> : null}
            {!mine ? <p className="mt-2 text-xs text-muted-foreground">This is not one of your subjects.</p> : null}
          </section>

          {groups.map((g) =>
            g.rows.length === 0 ? null : (
              <section key={g.key} className="game-card px-4 pb-1 pt-4" aria-label={g.title}>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-xl font-semibold">{g.title}</h2>
                  <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold", g.tagClass)}>{g.tag}</span>
                </div>
                <ul className="mt-2">
                  {g.rows.map(({ topic, tally, reading }) => {
                    const p = percent(tally!);
                    return (
                      <li key={topic.id} className="flex items-center gap-3 border-t-2 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="min-w-0 truncate font-bold">{topic.name}</p>
                            <span className="font-display text-lg font-semibold">{p}%</span>
                          </div>
                          <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                            <div className={cn("h-full rounded-full", BAR[level(p)])} style={{ width: `${Math.max(p, 3)}%` }} />
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {g.key === "strong" ? "Keep it fresh with Quick Five" : readingLine(reading, `${tally!.answered} questions`)}
                          </p>
                        </div>
                        {g.key === "strong" ? null : (
                          <Button size="sm" variant="outline" disabled={starting} onClick={() => practise(topic.id)}>
                            Practise
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ),
          )}

          {untried.length > 0 ? (
            <section className="game-card px-4 pb-1 pt-4" aria-label="Not tried yet">
              <h2 className="font-display text-xl font-semibold">Not tried yet</h2>
              <p className="text-sm text-muted-foreground">Fewer than enough answers in the last {days} days to judge.</p>
              <ul className="mt-2">
                {untried.map(({ topic, reading }) => (
                  <li key={topic.id} className="flex items-center gap-3 border-t-2 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{topic.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{readingLine(reading, "No lessons yet")}</p>
                    </div>
                    <Button size="sm" variant="outline" disabled={starting} onClick={() => practise(topic.id)}>
                      Practise
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Percent correct in each of the last six weeks (rolling 7-day blocks). Weeks with too few answers leave a gap. */
function WeeklyLine({ weeks }: { weeks: Tally[] }) {
  const points = weeks.map((w, i) => (w.answered >= SUBJECT_MIN ? { i, p: percent(w) } : null));
  const real = points.filter((x): x is { i: number; p: number } => x !== null);
  if (real.length < 2) return null;
  const W = 300;
  const H = 56;
  const x = (i: number) => (i / (weeks.length - 1)) * W;
  const y = (p: number) => H - 4 - (p / 100) * (H - 8);
  // A new stroke starts after each gap, so a missing week is never drawn as a score.
  const strokes: string[] = [];
  let open = false;
  for (const pt of points) {
    if (!pt) {
      open = false;
      continue;
    }
    strokes.push(`${open ? "L" : "M"}${x(pt.i).toFixed(1)} ${y(pt.p).toFixed(1)}`);
    open = true;
  }
  const first = real[0];
  const last = real[real.length - 1];
  return (
    <div className="mt-4 border-t-2 pt-3">
      <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Percent correct by week over the last six weeks, from ${first.p} to ${last.p} percent`}>
        <path d={strokes.join(" ")} fill="none" stroke="var(--color-primary)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>6 weeks ago</span>
        <span>This week</span>
      </div>
    </div>
  );
}
