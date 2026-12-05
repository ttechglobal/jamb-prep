import { AdminPage } from "@/components/admin/gate";
import { PeriodNav, periodFrom, Th } from "@/components/admin/period-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { adminRpc } from "@/lib/admin/data";
import { readCatalogue } from "@/lib/read/exl";
import type { ReadCatalogue } from "@/lib/read/types";

interface Practice {
  id: string;
  name: string;
  answers: number;
  people: number;
  marked: number;
  correct: number;
}
interface Lesson {
  lesson: string;
  opens: number;
  openers: number;
  finished: number;
}
interface Study {
  subjects: Practice[];
  topics: (Practice & { subject: string })[];
  lessons: Lesson[];
}

type Params = Promise<{ days?: string }>;

export default function AdminStudyPage({ searchParams }: { searchParams: Params }) {
  return (
    <AdminPage>
      <StudyData searchParams={searchParams} />
    </AdminPage>
  );
}

const right = (n: Practice | undefined) => (n && n.marked > 0 ? `${Math.round((n.correct / n.marked) * 100)}%` : "–");

/** The title, subject and topic of every published lesson, by id. */
function lessonNames(catalogue: ReadCatalogue) {
  return new Map(
    catalogue.subjects.flatMap((s) => s.topics.flatMap((t) => t.lessons.map((l) => [l.id, { title: l.title, topic: t.title, subject: s.name, key: s.subjectId ?? s.slug }] as const))),
  );
}

async function StudyData({ searchParams }: { searchParams: Params }) {
  const days = periodFrom((await searchParams).days);
  const [result, names] = await Promise.all([
    adminRpc<Study>("admin_study", { p_days: days }),
    // Without EXL the numbers still show; only the lesson names are missing.
    readCatalogue().then(lessonNames, () => null),
  ]);
  const header = (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="text-3xl font-semibold">Subjects and topics</h1>
      <RefreshButton at={result?.at} />
      <PeriodNav href="/admin/study" days={days} />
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
  const study = result.data;

  const subjects = new Map<string, { name: string; practice?: Practice; opens: number; finished: number }>(
    study.subjects.map((p) => [p.id, { name: p.name, practice: p, opens: 0, finished: 0 }]),
  );
  for (const l of study.lessons) {
    const info = names?.get(l.lesson);
    const key = info?.key ?? "unknown";
    const row = subjects.get(key) ?? { name: info?.subject ?? "Lesson no longer listed", opens: 0, finished: 0 };
    row.opens += l.opens;
    row.finished += l.finished;
    subjects.set(key, row);
  }
  const rows = [...subjects.values()].sort((a, b) => (b.practice?.answers ?? 0) - (a.practice?.answers ?? 0) || b.opens - a.opens);

  return (
    <div className="space-y-5">
      {header}
      <p className="text-sm text-muted-foreground">Last {days} days on the website, guests included. Finished lessons are counted for members only, once per student.</p>

      <Table title="By subject" empty="Nothing practised or read in this period." count={rows.length} head={["Subject", "Practising", "Answers", "Correct", "Lesson opens", "Lessons finished"]}>
        {rows.map((r) => (
          <Row key={r.name} first={r.name} cells={[r.practice?.people ?? 0, r.practice?.answers ?? 0, right(r.practice), r.opens, r.finished]} />
        ))}
      </Table>

      <Table title="Practice topics" sub="The 40 topics reaching the most people" empty="No questions answered in this period." count={study.topics.length} head={["Topic", "People", "Answers", "Correct"]}>
        {study.topics.map((t) => (
          <Row key={t.id} first={t.name} under={t.subject} cells={[t.people, t.answers, right(t)]} />
        ))}
      </Table>

      <Table title="Read lessons" empty="No lessons opened or finished in this period." count={study.lessons.length} head={["Lesson", "Opened by", "Opens", "Finished"]}>
        {study.lessons.map((l) => {
          const info = names?.get(l.lesson);
          return <Row key={l.lesson} first={info?.title ?? "Lesson no longer listed"} under={info ? `${info.subject} · ${info.topic}` : undefined} cells={[l.openers, l.opens, l.finished]} />;
        })}
      </Table>
    </div>
  );
}

function Table({ title, sub, head, count, empty, children }: { title: string; sub?: string; head: string[]; count: number; empty: string; children: React.ReactNode }) {
  return (
    <section className="game-card overflow-x-auto p-4" aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {sub ? <p className="text-sm text-muted-foreground">{sub}</p> : null}
      {count ? (
        <table className="mt-2 w-full text-left text-sm">
          <thead className="border-b text-muted-foreground">
            <tr>
              {head.map((h, i) => (
                <Th key={h} right={i > 0}>
                  {h}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">{children}</tbody>
        </table>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

function Row({ first, under, cells }: { first: string; under?: string; cells: (string | number)[] }) {
  return (
    <tr>
      <td className="px-3 py-1.5">
        <span className="font-semibold">{first}</span>
        {under ? <span className="block text-xs text-muted-foreground">{under}</span> : null}
      </td>
      {cells.map((c, i) => (
        <td key={i} className="px-3 py-1.5 text-right">
          {c}
        </td>
      ))}
    </tr>
  );
}
