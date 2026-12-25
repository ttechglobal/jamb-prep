import { closeReport } from "@/app/admin/actions";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { formatDate, Th } from "@/components/admin/period-nav";
import { QuestionCard, type AdminQuestion } from "@/components/admin/question-card";
import { RefreshButton } from "@/components/admin/refresh-button";
import { Button } from "@/components/ui/button";
import { WindowNav } from "@/components/admin/window-nav";
import { adminRpc } from "@/lib/admin/data";
import { inWindow, readWindow, windowArgs, type WindowParams } from "@/lib/admin/window";
import { readCatalogue } from "@/lib/read/exl";
import { matchTopic } from "@/lib/read/match";
import type { ReadCatalogue } from "@/lib/read/types";
import type { Topic } from "@/lib/types";

interface Marked {
  id: string;
  name: string;
  people: number;
  marked: number;
  correct: number;
}
interface Reading {
  since: string | null;
  reads: number;
  people: number;
  stops: { start: number; early: number; middle: number; finished: number };
  subjects: { subject: string; reads: number; people: number; avg_pct: number; finished: number }[];
  lessons: { lesson: string; title: string | null; subject: string | null; reads: number; avg_pct: number; finished: number }[];
}
interface Subjects {
  subjects: (Marked & { chose: number })[];
  weak: (Marked & { subject: string })[];
  reports: { id: string; at: string; note: string | null; question: AdminQuestion }[];
  suspect: AdminQuestion[];
  checked: number;
  topics: Topic[];
}

export default function AdminSubjectsPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <SubjectsData searchParams={searchParams} />
    </AdminPage>
  );
}

const pct = (m: Marked) => (m.marked > 0 ? Math.round((m.correct / m.marked) * 100) : null);
/** How many Read lessons belong to each topic, matched by name the way the app does it. */
function lessonCounts(catalogue: ReadCatalogue, topics: Topic[]) {
  const counts = new Map<string, number>();
  for (const subject of catalogue.subjects) {
    const bank = topics.filter((t) => t.subjectId === subject.subjectId);
    for (const group of subject.topics) {
      for (const lesson of group.lessons) {
        const match = matchTopic(bank, [lesson.topicTitle, group.title, lesson.title]);
        if (match) counts.set(match.id, (counts.get(match.id) ?? 0) + 1);
      }
    }
  }
  return counts;
}

async function SubjectsData({ searchParams }: { searchParams: WindowParams }) {
  const w = readWindow(await searchParams, "all");
  const [result, catalogue, reading] = await Promise.all([
    adminRpc<Subjects>("admin_subjects_window", windowArgs(w)),
    // Without EXL the numbers still show; only the lesson column is empty.
    readCatalogue().catch(() => null),
    // Until the reading migration is applied this is null and the card says so.
    adminRpc<Reading>("admin_reading"),
  ]);
  const header = (
    <div className="flex flex-wrap items-center gap-3">
      <div>
        <h1 className="text-3xl font-semibold">Subjects</h1>
        <p className="text-muted-foreground">What should I write or fix next? Topics and subjects {inWindow(w)}; reports and reading are all time.</p>
      </div>
      <RefreshButton at={result?.at} />
      <WindowNav path="/admin/study" window={w} />
    </div>
  );
  if (!result) {
    return (
      <div className="space-y-5">
        {header}
        <p role="alert">Couldn&apos;t load the numbers. Press Refresh to try again. If this is new, the database change may not be applied yet.</p>
      </div>
    );
  }
  const d = result.data;
  const lessons = catalogue ? lessonCounts(catalogue, d.topics) : null;

  return (
    <div className="space-y-5">
      {header}

      <AdminCard title="Write or improve these lessons next" sub="Topics at least 10 students have answered and mostly get wrong.">
        {d.weak.length ? (
          <table className="mt-2 w-full min-w-[32rem] text-left text-sm">
            <thead className="border-b text-muted-foreground">
              <tr>
                <Th>Topic</Th>
                <Th right>Students</Th>
                <Th right>Right</Th>
                <Th right>Lessons</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {d.weak.map((t) => {
                const count = lessons ? (lessons.get(t.id) ?? 0) : null;
                return (
                  <tr key={t.id}>
                    <td className="px-3 py-2">
                      <span className="font-semibold">{t.name}</span>
                      <span className="block text-xs text-muted-foreground">{t.subject}</span>
                    </td>
                    <td className="px-3 py-2 text-right font-display text-lg font-semibold">{t.people}</td>
                    <td className="px-3 py-2 text-right font-bold text-gold-ink">{pct(t)}%</td>
                    <td className="px-3 py-2 text-right">{count === null ? "–" : count === 0 ? <b>None yet</b> : count}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">No topic fits that yet.</p>
        )}
      </AdminCard>

      <AdminCard
        id="reports"
        title={d.reports.length ? `${d.reports.length} reported ${d.reports.length === 1 ? "question" : "questions"}` : "Reported questions"}
        sub={d.reports.length ? "A student said something is wrong. Open one, check the keyed answer, then close it." : "Nothing waiting."}
      >
        {d.reports.length ? (
          <div className="mt-2 space-y-2">
            {d.reports.map((r) => (
              <QuestionCard key={r.id} q={r.question} summary={`Reported ${formatDate(r.at)}${r.note ? `: ${r.note}` : ""}`}>
                <form action={closeReport} className="flex flex-wrap gap-2 pt-1">
                  <input type="hidden" name="id" value={r.id} />
                  <Button type="submit" size="lg" name="status" value="resolved">
                    I fixed it
                  </Button>
                  <Button type="submit" size="lg" variant="outline" name="status" value="dismissed">
                    The question is fine
                  </Button>
                </form>
              </QuestionCard>
            ))}
          </div>
        ) : null}
      </AdminCard>

      <AdminCard
        title="Answer keys to check"
        sub={
          d.suspect.length
            ? "Almost nobody gets these right, or most choose the same other option."
            : `None look wrong so far. ${d.checked} ${d.checked === 1 ? "question has" : "questions have"} 5 or more answers, so this gets sharper as more arrive.`
        }
      >
        {d.suspect.length ? (
          <div className="mt-2 space-y-2">
            {d.suspect.map((q) => (
              <QuestionCard key={q.id} q={q} summary={`Keyed answer ${q.correct}`} />
            ))}
          </div>
        ) : null}
      </AdminCard>

      <ReadingCard reading={reading?.data ?? null} />

      <AdminCard title="By subject" sub="Chose it counts members. Practised counts everyone, guests too.">
        <table className="mt-2 w-full min-w-[34rem] text-left text-sm">
          <thead className="border-b text-muted-foreground">
            <tr>
              <Th>Subject</Th>
              <Th right>Chose it</Th>
              <Th right>Practised</Th>
              <Th right>Right</Th>
              <Th>Note</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {d.subjects.map((s) => {
              const right = pct(s);
              const note =
                right !== null && right < 30 && s.marked >= 30
                  ? "Close to guessing: check these questions"
                  : s.chose >= 10 && s.people < s.chose * 0.75
                    ? "Chosen far more than practised"
                    : "";
              return (
                <tr key={s.id}>
                  <th scope="row" className="px-3 py-2 font-semibold">
                    {s.name}
                  </th>
                  <td className="px-3 py-2 text-right">{s.chose}</td>
                  <td className="px-3 py-2 text-right">{s.people}</td>
                  <td className="px-3 py-2 text-right font-semibold">{right === null ? "–" : `${right}%`}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{note}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </AdminCard>
    </div>
  );
}

const nice = (slug: string | null) => (slug ? slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : "Unknown");

/** Which subjects are read, and where people stop. Counts each person once per lesson, at their furthest point. */
function ReadingCard({ reading }: { reading: Reading | null }) {
  if (!reading) {
    return (
      <AdminCard title="Reading" sub="Which lessons are read, and where students stop.">
        <p className="mt-2 text-sm text-muted-foreground">Not available yet. The reading database change may not be applied.</p>
      </AdminCard>
    );
  }
  if (reading.reads === 0) {
    return (
      <AdminCard title="Reading" sub="Which lessons are read, and where students stop.">
        <p className="mt-2 text-sm text-muted-foreground">Counting has started. Numbers show once students have read lessons.</p>
      </AdminCard>
    );
  }
  const s = reading.stops;
  const stops: [string, number][] = [
    ["Left in the first quarter", s.start],
    ["Left before the middle", s.early],
    ["Left in the second half", s.middle],
    ["Finished", s.finished],
  ];
  return (
    <AdminCard
      title="Reading"
      sub={`${reading.people} ${reading.people === 1 ? "student" : "students"} read ${reading.reads} lessons since ${reading.since ? formatDate(reading.since) : "counting began"}. Each student counts once per lesson, at their furthest point.`}
    >
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stops.map(([label, n]) => (
          <li key={label} className="rounded-xl bg-muted p-3">
            <p className="font-display text-2xl font-semibold">{Math.round((n / reading.reads) * 100)}%</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </li>
        ))}
      </ul>

      <table className="mt-4 w-full min-w-[30rem] text-left text-sm">
        <thead className="border-b text-muted-foreground">
          <tr>
            <Th>Subject</Th>
            <Th right>Students</Th>
            <Th right>Lessons read</Th>
            <Th right>Average reached</Th>
            <Th right>Finished</Th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {reading.subjects.map((r) => (
            <tr key={r.subject ?? "none"}>
              <th scope="row" className="px-3 py-2 font-semibold">
                {nice(r.subject)}
              </th>
              <td className="px-3 py-2 text-right">{r.people}</td>
              <td className="px-3 py-2 text-right">{r.reads}</td>
              <td className="px-3 py-2 text-right">{r.avg_pct}%</td>
              <td className="px-3 py-2 text-right">{Math.round((r.finished / r.reads) * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="mt-4 w-full min-w-[30rem] text-left text-sm">
        <thead className="border-b text-muted-foreground">
          <tr>
            <Th>Most read lessons</Th>
            <Th right>Read</Th>
            <Th right>Average reached</Th>
            <Th right>Finished</Th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {reading.lessons.map((l) => (
            <tr key={l.lesson}>
              <td className="px-3 py-2">
                <span className="font-semibold">{l.title ?? "Untitled lesson"}</span>
                <span className="block text-xs text-muted-foreground">{nice(l.subject)}</span>
              </td>
              <td className="px-3 py-2 text-right">{l.reads}</td>
              <td className="px-3 py-2 text-right">{l.avg_pct}%</td>
              <td className="px-3 py-2 text-right">{Math.round((l.finished / l.reads) * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </AdminCard>
  );
}
