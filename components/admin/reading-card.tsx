import { AdminCard } from "@/components/admin/card";
import { formatDate, Th } from "@/components/admin/period-nav";

export interface Reading {
  since: string | null;
  reads: number;
  people: number;
  stops: { start: number; early: number; middle: number; finished: number };
  subjects: { subject: string; reads: number; people: number; avg_pct: number; finished: number }[];
  lessons: { lesson: string; title: string | null; subject: string | null; reads: number; avg_pct: number; finished: number }[];
}

const nice = (slug: string | null) => (slug ? slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : "Unknown");

/** Which subjects are read, and where people stop. Counts each person once per lesson, at their furthest point. */
export function ReadingCard({ reading }: { reading: Reading | null }) {
  if (!reading) {
    return (
      <AdminCard title="Reading">
        <p className="mt-2 text-sm text-muted-foreground">Not available yet. The reading database change may not be applied.</p>
      </AdminCard>
    );
  }
  if (reading.reads === 0) {
    return (
      <AdminCard title="Reading">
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
