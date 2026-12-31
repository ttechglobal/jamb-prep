"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { Meter, SubjectIcon } from "@/components/game/game-ui";
import { Button } from "@/components/ui/button";
import { subjectStyle } from "@/lib/game/subject-style";
import type { QuizResult } from "@/lib/quiz/client";

type Row = NonNullable<QuizResult["review"]>[number];
interface Tally {
  right: number;
  wrong: number;
  skipped: number;
  total: number;
}

function tally(rows: Row[]): Tally {
  const right = rows.filter((r) => r.selected === r.correctOption).length;
  const skipped = rows.filter((r) => !r.selected).length;
  return { right, skipped, wrong: rows.length - right - skipped, total: rows.length };
}

function group(rows: Row[], key: (r: Row) => string) {
  const groups = new Map<string, Row[]>();
  for (const r of rows) groups.set(key(r), [...(groups.get(key(r)) ?? []), r]);
  return [...groups];
}

export const duration = (sec: number) => {
  const m = Math.floor(sec / 60);
  return m ? `${m}m ${sec % 60}s` : `${sec}s`;
};

function Figure({ term, value, className = "bg-muted" }: { term: string; value: string | number; className?: string }) {
  return (
    <div className={`flex flex-col-reverse rounded-2xl px-2 py-2 text-center ${className}`}>
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="font-display text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/**
 * A mock taken apart for a Premium student: answers, time, and every topic on the paper. Worked out from the answer
 * review, so it opens when the answers do.
 */
export function MockAnalysis({ result, allowedSec, onClose }: { result: QuizResult; allowedSec: number; onClose: () => void }) {
  // Braces matter: some browsers return a promise from scrollTo, which React would take for a cleanup.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);
  const rows = result.review ?? [];
  const all = tally(rows);
  const subjects = result.bySubject.map((s) => {
    const own = rows.filter((r) => r.question.subjectId === s.id);
    const topics = group(own, (r) => r.question.topicName || "Other")
      .map(([topic, list]) => ({ topic, ...tally(list) }))
      .sort((a, b) => a.right / a.total - b.right / b.total || b.total - a.total);
    return { ...s, ...tally(own), topics };
  });
  // Two questions at least: one right answer does not make a strength.
  const strong = subjects
    .flatMap((s) => s.topics.map((t) => ({ ...t, subject: s.name, subjectId: s.id })))
    .filter((t) => t.topic !== "Other" && t.total >= 2 && t.right / t.total >= 0.6)
    .sort((a, b) => b.right / b.total - a.right / a.total || b.total - a.total)
    .slice(0, 3);

  return (
    <div className="mx-auto w-full max-w-xl space-y-3 px-4 pb-10 pt-2">
      <header className="flex items-center gap-2">
        <Button variant="ghost" size="icon-lg" aria-label="Back to results" onClick={onClose}>
          <X aria-hidden className="size-5!" />
        </Button>
        <h1 className="text-xl font-semibold">Full analysis</h1>
      </header>

      <section aria-labelledby="answers-title" className="game-card space-y-3 p-4">
        <h2 id="answers-title" className="text-lg font-semibold">Your answers</h2>
        <dl className="grid grid-cols-3 gap-2">
          <Figure term="Right" value={all.right} className="bg-success-soft" />
          <Figure term="Wrong" value={all.wrong} className="bg-danger-soft" />
          <Figure term="Not answered" value={all.skipped} />
        </dl>
        {all.skipped ? <p className="text-sm text-muted-foreground">JAMB takes no marks off for a wrong answer, so never leave one blank.</p> : null}
      </section>

      <section aria-labelledby="time-title" className="game-card space-y-3 p-4">
        <h2 id="time-title" className="text-lg font-semibold">Your time</h2>
        <dl className="grid grid-cols-3 gap-2">
          <Figure term="Used" value={duration(result.durationSec)} />
          <Figure term="Allowed" value={duration(allowedSec)} />
          <Figure term="A question" value={duration(Math.round(result.durationSec / result.total))} />
        </dl>
      </section>

      {strong.length ? (
        <section aria-labelledby="strong-title" className="game-card p-4">
          <h2 id="strong-title" className="text-lg font-semibold">Your strongest topics</h2>
          <ul className="mt-1 divide-y">
            {strong.map((t) => (
              <li key={`${t.subjectId}-${t.topic}`} className="flex min-h-14 items-center gap-3 py-2">
                <SubjectIcon id={t.subjectId} className="size-9" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block font-semibold">{t.topic}</span>
                  <span className="block text-sm text-muted-foreground">
                    {t.subject} · {t.right} of {t.total} right
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {subjects.map((s) => (
        <section key={s.id} aria-label={s.name} className="game-card p-4">
          <div className="flex items-center gap-3">
            <SubjectIcon id={s.id} className="size-9" />
            <div className="min-w-0 flex-1 leading-tight">
              <h2 className="text-lg font-semibold">{s.name}</h2>
              <p className="text-sm text-muted-foreground">
                {s.right} right · {s.wrong} wrong · {s.skipped} not answered
              </p>
            </div>
          </div>
          <ul className="mt-3 space-y-2.5 border-t pt-3">
            {s.topics.map((t) => (
              <li key={t.topic}>
                <div className="flex justify-between gap-2 text-sm">
                  <span className="min-w-0 leading-tight">{t.topic}</span>
                  <span className="shrink-0 font-display font-semibold tabular-nums">{t.right}/{t.total}</span>
                </div>
                <Meter percent={(t.right / t.total) * 100} label={`${t.topic} score`} className="mt-1 h-1.5" color={subjectStyle(s.id).color} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
