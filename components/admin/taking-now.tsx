import { AdminCard } from "@/components/admin/card";
import { Th } from "@/components/admin/period-nav";
import { adminDb } from "@/lib/admin/auth";

/** An open paper checks in every minute, so one heard from this recently is on screen. */
const ACTIVE_MS = 150_000;

interface Row {
  name: string;
  total: number;
  answers: Record<string, string>;
  used_sec: number | null;
  seen_at: string | null;
  left_count: number | null;
  quizzes: { seconds_per_question: number };
}

/** The unfinished papers of a mock still open, split by whether they are on screen. */
async function read() {
  const now = Date.now();
  const { data, error } = await adminDb()
    .from("quiz_attempts")
    .select("name, total, answers, used_sec, seen_at, left_count, quizzes!inner(seconds_per_question, open_to_all, closes_at)")
    .eq("quizzes.open_to_all", true)
    .gt("quizzes.closes_at", new Date(now).toISOString())
    .is("submitted_at", null)
    .order("seen_at", { ascending: false })
    .limit(500);
  if (error) return null;
  const rows = data as unknown as Row[];
  const active = rows.filter((r) => r.seen_at && now - Date.parse(r.seen_at) < ACTIVE_MS);
  return { active, away: rows.length - active.length };
}

/**
 * Who has a mock paper open. One small read each time the page is opened or refreshed, never kept and never
 * polled. Only call this behind the admin gate.
 */
export async function TakingNow() {
  const result = await read();
  if (!result) return <p className="game-card p-4">Couldn&apos;t read who is taking the mock. Refresh to try again.</p>;
  const { active, away } = result;

  return (
    <AdminCard
      title={`Taking it now: ${active.length}`}
      sub={`${away} more started but ${away === 1 ? "is" : "are"} not on the paper at the moment. Press Refresh to check again.`}
    >
      {active.length ? (
        <table className="mt-2 w-full text-left text-sm">
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Answered</Th>
              <Th>Time left</Th>
              <Th>Left page</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {active.map((r, i) => (
              <tr key={i}>
                <td className="px-3 py-2 font-semibold">{r.name}</td>
                <td className="px-3 py-2 tabular-nums">
                  {Object.keys(r.answers).length} of {r.total}
                </td>
                <td className="px-3 py-2 tabular-nums">{Math.max(Math.round((r.total * r.quizzes.seconds_per_question - (r.used_sec ?? 0)) / 60), 0)} min</td>
                <td className="px-3 py-2 tabular-nums">{r.left_count ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Nobody has the paper open right now.</p>
      )}
    </AdminCard>
  );
}
