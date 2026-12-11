"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { useStartSession } from "@/hooks/use-start-session";
import { useAppState } from "@/lib/app-state";
import { MINUTE, cached } from "@/lib/cache";
import { SUBJECTS } from "@/lib/catalog";
import { subjectPractice } from "@/lib/engine/presets";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Rules in ../jambprep-design/progress/SPEC.md. */
export const RANGES = [7, 14, 30] as const;
export type Days = (typeof RANGES)[number];
export const SUBJECT_MIN = 5;
export const STRONG = 70;
export const WEAK = 50;
const SHOWN = 5;
const PRACTICE_COUNT = 10;

export interface Tally {
  answered: number;
  correct: number;
}
export interface Topic extends Tally {
  topicId: string;
  name: string;
  subjectId: string;
}
export interface Range extends Tally {
  days: number;
  subjects: (Tally & { subjectId: string })[];
  /** Only topics with enough answers to judge: the server leaves the rest out. */
  topics: Topic[];
}
export type Analytics = Record<`${Days}`, Range>;

export const percent = (t: Tally) => Math.round((t.correct / t.answered) * 100);
export const level = (p: number) => (p >= STRONG ? "strong" : p >= WEAK ? "middle" : "weak");
export const BAR = { strong: "bg-primary", middle: "bg-gold", weak: "bg-destructive" } as const;

/** The student's numbers for the last 7, 14 and 30 days. Cached, so every screen that shows them shares one request. */
export function loadAnalytics() {
  return cached("user:analytics", 5 * MINUTE, async () => {
    const { data, error } = await supabase().rpc("get_my_analytics");
    if (error) throw error;
    return data as Analytics;
  });
}

/** Percent correct over the last 7, 14 or 30 days, by subject and by topic. One request covers all three. */
export function Accuracy() {
  const { profile } = useAppState();
  const [days, setDays] = useState<Days>(7);
  const [data, setData] = useState<Analytics | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    cached("user:analytics", 5 * MINUTE, async () => {
      const { data, error } = await supabase().rpc("get_my_analytics");
      if (error) throw error;
      return data as Analytics;
    })
      .then(setData)
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (!profile) return null;
  const range = data?.[`${days}`];

  return (
    <div className="flex flex-col gap-4">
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
          <Button variant="outline" size="lg" className="mt-2" onClick={load}>
            Try again
          </Button>
        </div>
      ) : !range ? (
        <div className="grid place-items-center py-10 text-muted-foreground" aria-busy="true">
          <Loader2 className="size-7 animate-spin" aria-hidden />
        </div>
      ) : range.answered === 0 ? (
        <div className="game-card p-5 text-center">
          <p className="font-display text-lg font-semibold">Nothing in the last {days} days</p>
          <p className="mt-1 text-sm text-muted-foreground">Answer a few questions and your results show here.</p>
          <Link href="/practice" className={buttonVariants({ size: "lg", className: "mt-3" })}>
            Start practising
          </Link>
        </div>
      ) : (
        <RangeView range={range} subjectIds={profile.subjectIds} />
      )}
    </div>
  );
}

function RangeView({ range, subjectIds }: { range: Range; subjectIds: string[] }) {
  const { start, starting } = useStartSession();
  const [chosen, setChosen] = useState<string | null>(null);

  const stats: [string, string][] = [
    ["Correct", `${percent(range)}%`],
    ["Questions", String(range.answered)],
    [range.days === 1 ? "Day practised" : "Days practised", String(range.days)],
  ];
  const by = (kind: keyof typeof BAR) =>
    range.topics
      .filter((t) => level(percent(t)) === kind)
      .sort((a, b) => (kind === "strong" ? percent(b) - percent(a) : percent(a) - percent(b)) || b.answered - a.answered)
      .slice(0, SHOWN);
  const groups = [
    { title: "Work on these", topics: by("weak") },
    { title: "Getting there", topics: by("middle") },
    { title: "You are strong here", topics: by("strong") },
  ].filter((g) => g.topics.length > 0);

  return (
    <>
      <dl className="game-card grid grid-cols-3 gap-2 p-4 text-center">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dd className="font-display text-3xl font-semibold leading-none">{value}</dd>
            <dt className="mt-1 text-xs text-muted-foreground">{label}</dt>
          </div>
        ))}
      </dl>

      <section aria-labelledby="by-subject" className="game-card p-4">
        <h2 id="by-subject" className="font-display text-lg font-semibold">
          By subject
        </h2>
        <ul className="mt-3 flex flex-col gap-3">
          {subjectIds.map((id) => {
            const t = range.subjects.find((s) => s.subjectId === id);
            const p = t && t.answered >= SUBJECT_MIN ? percent(t) : null;
            return (
              <li key={id} className="flex items-center gap-3">
                <SubjectIcon id={id} className="size-9 rounded-lg" iconClassName="size-4" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline gap-2">
                    <span className="min-w-0 truncate font-medium">{SUBJECTS.find((s) => s.id === id)?.name}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                      {t?.answered ?? 0} {t?.answered === 1 ? "question" : "questions"}
                    </span>
                    <span className="w-11 shrink-0 text-right font-display font-semibold">{p === null ? "–" : `${p}%`}</span>
                  </p>
                  <div aria-hidden className="mt-1 h-2.5 overflow-hidden rounded-full bg-muted">
                    {p === null ? null : <div className={cn("h-full rounded-full", BAR[level(p)])} style={{ width: `${Math.max(p, 3)}%` }} />}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {groups.length === 0 ? (
        <p className="game-card p-4 text-sm text-muted-foreground">
          Your strong and weak topics show once you have answered a few questions in the same topic.
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.title} aria-label={g.title} className="game-card p-4">
            <h2 className="font-display text-lg font-semibold">{g.title}</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {g.topics.map((t) => (
                <li key={t.topicId} className="flex items-center gap-3 rounded-xl border-2 p-2.5">
                  <SubjectIcon id={t.subjectId} className="size-9 rounded-lg" iconClassName="size-4" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-tight">{t.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {percent(t)}% · {t.correct} of {t.answered} correct
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="lg"
                    disabled={starting}
                    aria-label={`Practise ${t.name}`}
                    onClick={() => {
                      setChosen(t.topicId);
                      start(subjectPractice(t.subjectId, t.topicId, PRACTICE_COUNT));
                    }}
                  >
                    {starting && chosen === t.topicId ? <Loader2 className="animate-spin" aria-hidden /> : "Practise"}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
