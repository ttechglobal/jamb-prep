import { Blocks } from "@/components/content/blocks";
import { Meter, SubjectIcon } from "@/components/game/game-ui";
import { analyseMock, mostBlank, mostMissed, percent, type QuestionStat, type Share, SMALL_GROUP, solidTopic } from "@/lib/admin/mock-analysis";
import type { Paper } from "@/lib/admin/mock-papers";
import { SUBJECTS } from "@/lib/catalog";
import { subjectStyle } from "@/lib/game/subject-style";
import type { QuizQuestion } from "@/lib/quiz/client";

export const subjectName = (id: string) => SUBJECTS.find((s) => s.id === id)?.name ?? id;
const named = (t: Share) => `${t.topic} (${subjectName(t.subjectId)}, ${percent(t.right, t.chances)}% right)`;

/** One mock written up: the findings first, then each subject with the questions behind them. */
export function MockReport({ paper }: { paper: Paper }) {
  const a = analyseMock(paper.quiz_questions, paper.quiz_attempts, paper.seconds_per_question);
  // Findings in words name only groups big enough to speak for.
  const big = a.subjects.filter((s) => s.students >= SMALL_GROUP);
  const weakTopics = a.topics.filter((t) => solidTopic(t) && t.students >= SMALL_GROUP).slice(0, 3);
  const stopped = [
    ["Never handed in", a.stopped.notSubmitted],
    ["Handed in mostly blank", a.stopped.mostlyBlank],
    ["Done in under 10 minutes", a.stopped.underTenMinutes],
    ["Ran out of time", a.stopped.ranOutOfTime],
    ["Left the page", a.stopped.leftThePage],
  ] as const;

  return (
    <div className="space-y-4">
      <section className="game-card space-y-2 p-5" aria-labelledby="short-title">
        <h2 id="short-title" className="text-xl font-semibold">In short</h2>
        <p>
          {a.started} students started and {a.counted} answered at least half the paper. Their middle score was {a.medianScore} out of 400, in {a.medianMinutes} minutes.
        </p>
        {big.length > 1 ? (
          <p>
            Of the subjects many students sat, <strong>{subjectName(big[0].subjectId)}</strong> was weakest ({percent(big[0].right, big[0].chances)}% right) and{" "}
            <strong>{subjectName(big[big.length - 1].subjectId)}</strong> strongest ({percent(big[big.length - 1].right, big[big.length - 1].chances)}%).
          </p>
        ) : null}
        {weakTopics.length ? <p>The weakest topics: {weakTopics.map(named).join("; ")}.</p> : null}
      </section>

      <section className="game-card p-5" aria-labelledby="subjects-title">
        <h2 id="subjects-title" className="text-xl font-semibold">Subjects</h2>
        <p className="text-sm text-muted-foreground">Share of answers that were right. Tap a subject to jump to it.</p>
        <ul className="mt-3 space-y-3">
          {a.subjects.map((s) => (
            <li key={s.subjectId}>
              <a href={`#${s.subjectId}`} className="flex items-center gap-3">
                <SubjectIcon id={s.subjectId} className="size-9" />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2 text-sm">
                    <span className="font-semibold">
                      {subjectName(s.subjectId)}
                      <span className="font-normal text-muted-foreground"> · {s.students} {s.students === 1 ? "student" : "students"}{s.students < SMALL_GROUP ? ", small group" : ""}</span>
                    </span>
                    <span className="font-display font-semibold tabular-nums">{percent(s.right, s.chances)}%</span>
                  </span>
                  <Meter percent={percent(s.right, s.chances)} label={`${subjectName(s.subjectId)} share right`} className="mt-1 h-2" color={subjectStyle(s.subjectId).color} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      {a.subjects.map((s) => {
        const topics = a.topics.filter((t) => t.subjectId === s.subjectId && solidTopic(t));
        // With few topics, a topic is listed once, as weak or as strong.
        const weak = topics.filter((t) => t.right / t.chances < 0.5).slice(0, 4);
        const strong = topics.filter((t) => t.right / t.chances >= 0.5).reverse().slice(0, 3);
        const missed = mostMissed(a.stats, s.subjectId);
        const blank = mostBlank(a.stats, s.subjectId);
        return (
          <section key={s.subjectId} id={s.subjectId} className="game-card scroll-mt-20 space-y-4 p-5" aria-label={subjectName(s.subjectId)}>
            <header className="flex items-center gap-3">
              <SubjectIcon id={s.subjectId} className="size-10" />
              <div>
                <h2 className="text-xl font-semibold">{subjectName(s.subjectId)}</h2>
                <p className="text-sm text-muted-foreground">
                  {percent(s.right, s.chances)}% right · {s.students} {s.students === 1 ? "student" : "students"}{s.students < SMALL_GROUP ? " · small group, read with care" : ""}
                </p>
              </div>
            </header>
            <div className="grid gap-4 sm:grid-cols-2">
              <Topics title="Weak topics" rows={weak} />
              <Topics title="Strong topics" rows={strong} />
            </div>
            {missed.length ? <Questions title="Questions most students missed" list={missed} /> : null}
            {blank.length ? <Questions title="Questions most left blank" list={blank} /> : null}
            {s.students < 8 ? <p className="text-sm text-muted-foreground">Questions are listed once 8 students have sat the subject.</p> : null}
          </section>
        );
      })}

      <section className="game-card p-5" aria-labelledby="took-title">
        <h2 id="took-title" className="text-xl font-semibold">How they took it</h2>
        <p className="text-sm text-muted-foreground">Signs of a problem with the paper, the clock or the phone, among everyone who started.</p>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {stopped.map(([label, n]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

function Topics({ title, rows }: { title: string; rows: Share[] }) {
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>
      {rows.length ? (
        <ul className="mt-1 divide-y text-sm">
          {rows.map((t) => (
            <li key={t.topic} className="flex justify-between gap-3 py-1.5">
              <span>{t.topic}</span>
              <span className="font-display font-semibold tabular-nums">{percent(t.right, t.chances)}%</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">None with enough questions.</p>
      )}
    </div>
  );
}

function Questions({ title, list }: { title: string; list: QuestionStat<QuizQuestion>[] }) {
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>
      <ol className="mt-2 grid gap-3 lg:grid-cols-2">
        {list.map((q) => (
          <li key={q.position} className="space-y-2 rounded-2xl border p-3">
            <p className="text-sm text-muted-foreground">
              {q.topic} · {q.sat - q.right} of {q.sat} did not get it{q.blank ? `, ${q.blank} blank` : ""}
            </p>
            {q.question.instruction ? <Blocks blocks={q.question.instruction} className="text-sm italic text-muted-foreground" /> : null}
            <Blocks blocks={q.question.stem} className="font-semibold" />
            <ul className="space-y-1 text-sm">
              {q.question.options.map((o) => (
                <li key={o.key} className={o.key === q.key ? "flex items-start gap-2 rounded-lg bg-success-soft px-2 py-1 font-semibold" : "flex items-start gap-2 px-2 py-1"}>
                  <span>{o.key}</span>
                  <Blocks blocks={o.blocks} className="flex-1" />
                  <span className="tabular-nums">{percent(q.picks[o.key] ?? 0, q.sat)}%</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
