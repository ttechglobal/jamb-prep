import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { Th } from "@/components/admin/period-nav";
import { pickWindow } from "@/lib/admin/pick-window";
import { questionsPage, type Marked } from "@/lib/admin/questions";
import type { WindowParams } from "@/lib/admin/window";
import { readCatalogue } from "@/lib/read/exl";
import { matchTopic } from "@/lib/read/match";
import type { ReadCatalogue } from "@/lib/read/types";
import type { Topic } from "@/lib/types";

export default function AdminWriteNextPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <WriteNext searchParams={searchParams} />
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

async function WriteNext({ searchParams }: { searchParams: WindowParams }) {
  const w = await pickWindow(searchParams, "all");
  const [result, catalogue] = await Promise.all([
    questionsPage(w),
    // Without EXL the numbers still show; only the lesson column is empty.
    readCatalogue().catch(() => null),
  ]);
  const head = <PageHead title="Questions" question="What should I write or improve next?" at={result?.at ?? null} section="questions" path="/admin/study/topics" window={w} />;
  if (!result) {
    return (
      <div className="space-y-5">
        {head}
        <LoadFailed what="the numbers" />
      </div>
    );
  }
  const d = result.data;
  const lessons = catalogue ? lessonCounts(catalogue, d.topics) : null;

  return (
    <div className="space-y-5">
      {head}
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
