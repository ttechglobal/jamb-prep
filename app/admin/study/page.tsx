import { closeReport, keyIsRight } from "@/app/admin/actions";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { formatDate } from "@/components/admin/period-nav";
import { QuestionCard, type AdminQuestion } from "@/components/admin/question-card";
import { Button } from "@/components/ui/button";
import { pickWindow } from "@/lib/admin/pick-window";
import { questionsPage, type QuestionsPage } from "@/lib/admin/questions";
import { adminWaiting } from "@/lib/admin/waiting";
import type { WindowParams } from "@/lib/admin/window";

export default function AdminToCheckPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <ToCheck searchParams={searchParams} />
    </AdminPage>
  );
}

/** "Key says A. 9 of 11 chose D, 1 chose A." */
function keySummary(q: AdminQuestion) {
  const picks = Object.entries(q.picked).sort((a, b) => b[1] - a[1]);
  const all = picks.reduce((n, [, times]) => n + times, 0);
  const top = picks.find(([key]) => key !== q.correct);
  const right = (q.correct && q.picked[q.correct]) || 0;
  return `Key says ${q.correct}. ${top ? `${top[1]} of ${all} chose ${top[0]}, ` : ""}${right} got it right.`;
}

type Report = QuestionsPage["reports"][number];

/** Reports on the same question are one job. The oldest comes first. */
function byQuestion(reports: Report[]) {
  const found = new Map<string, Report[]>();
  for (const r of reports) found.set(r.question.id, [...(found.get(r.question.id) ?? []), r]);
  return [...found.values()];
}

function reportSummary(reports: Report[]) {
  const notes = [...new Set(reports.flatMap((r) => (r.note ? [r.note] : [])))].join("; ");
  return `Reported ${reports.length > 1 ? `${reports.length} times, first on ` : ""}${formatDate(reports[0].at)}${notes ? `: ${notes}` : ""}`;
}

/** Jobs, so all time: the range only picks which kept read is used. */
async function ToCheck({ searchParams }: { searchParams: WindowParams }) {
  const [result, waiting] = await Promise.all([questionsPage(await pickWindow(searchParams, "all")), adminWaiting()]);
  const head = <PageHead title="Questions" question="Which questions need fixing?" at={result?.at ?? null} section="questions" path="/admin/study" />;
  if (!result) {
    return (
      <div className="space-y-5">
        {head}
        <LoadFailed what="the questions" />
      </div>
    );
  }
  const d = result.data;
  const reported = byQuestion(d.reports);
  const keys = Math.max(waiting?.data.keys.n ?? 0, d.suspect.length);

  return (
    <div className="space-y-5">
      {head}
      <AdminCard
        id="reports"
        title={reported.length ? `Reported questions (${reported.length})` : "Reported questions"}
        sub={
          reported.length
            ? `${d.reports.length} ${d.reports.length === 1 ? "report" : "reports"} from students. Open one, check the keyed answer, then close it.`
            : "Nothing waiting."
        }
      >
        {d.reports.length ? (
          <div className="mt-2 space-y-2">
            {reported.map((all) => (
              <QuestionCard key={all[0].question.id} q={all[0].question} summary={reportSummary(all)}>
                <form action={closeReport} className="flex flex-wrap gap-2 pt-1">
                  {all.map((r) => (
                    <input key={r.id} type="hidden" name="id" value={r.id} />
                  ))}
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
        id="keys"
        title={d.suspect.length ? `Answer keys to check (${keys > d.suspect.length ? `${d.suspect.length} of ${keys}` : keys})` : "Answer keys to check"}
        sub={
          d.suspect.length
            ? "Almost nobody gets these right, or most choose the same other option. Some are only hard. Say the key is right and it leaves this list."
            : `None look wrong so far. ${d.checked} ${d.checked === 1 ? "question has" : "questions have"} 5 or more answers, so this gets sharper as more arrive.`
        }
      >
        {d.suspect.length ? (
          <div className="mt-2 space-y-2">
            {d.suspect.map((q) => (
              <QuestionCard key={q.id} q={q} summary={keySummary(q)}>
                <form action={keyIsRight} className="pt-1">
                  <input type="hidden" name="id" value={q.id} />
                  <Button type="submit" size="lg" variant="outline">
                    The key is right
                  </Button>
                </form>
              </QuestionCard>
            ))}
          </div>
        ) : null}
      </AdminCard>
    </div>
  );
}
