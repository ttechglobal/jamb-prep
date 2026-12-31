import { subjectName } from "@/components/admin/mock-report";
import { Th } from "@/components/admin/period-nav";
import { type Across, acrossMocks, analyseMock, percent, solidTopic } from "@/lib/admin/mock-analysis";
import type { Paper } from "@/lib/admin/mock-papers";

/** Subjects and topics over every mock. Papers differ, so questions stay on each mock's own report. */
export function MockAcross({ papers }: { papers: Paper[] }) {
  const a = acrossMocks(papers.map((p) => analyseMock(p.quiz_questions, p.quiz_attempts, p.seconds_per_question)));
  const titles = papers.map((p) => p.title);
  return (
    <div className="space-y-4">
      <section className="game-card overflow-x-auto p-5" aria-labelledby="across-subjects">
        <h2 id="across-subjects" className="text-xl font-semibold">Subjects</h2>
        <p className="text-sm text-muted-foreground">Share of answers that were right, weakest first.</p>
        <Table rows={a.subjects} titles={titles} />
      </section>
      <section className="game-card overflow-x-auto p-5" aria-labelledby="across-topics">
        <h2 id="across-topics" className="text-xl font-semibold">Topics</h2>
        <p className="text-sm text-muted-foreground">Topics with 3 questions or more and 5 sittings or more, weakest first.</p>
        <Table rows={a.topics.filter(solidTopic)} titles={titles} topics />
      </section>
    </div>
  );
}

function Table({ rows, titles, topics }: { rows: Across[]; titles: string[]; topics?: boolean }) {
  return (
    <table className="mt-2 w-full text-left text-sm">
      <thead>
        <tr>
          {topics ? <Th>Topic</Th> : null}
          <Th>Subject</Th>
          <Th>All mocks</Th>
          {titles.map((t) => (
            <Th key={t}>{t}</Th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map((r) => (
          <tr key={`${r.subjectId}:${r.topic}`}>
            {topics ? <td className="px-3 py-2 font-semibold">{r.topic}</td> : null}
            <td className="px-3 py-2">{subjectName(r.subjectId)}</td>
            <td className="px-3 py-2 font-semibold tabular-nums">{percent(r.right, r.chances)}%</td>
            {r.each.map((n, i) => (
              <td key={titles[i]} className="px-3 py-2 tabular-nums">{n === null ? "" : `${n}%`}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
