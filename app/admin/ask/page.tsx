import { AdminPage } from "@/components/admin/gate";
import { adminDb } from "@/lib/admin/auth";

export default function AdminAskPage() {
  return (
    <AdminPage>
      <Questions />
    </AdminPage>
  );
}

type Row = { question: string; times: number; answered: boolean; last_at: string };

async function Questions() {
  const db = adminDb();
  const top = (answered: boolean) =>
    db
      .from("ask_questions")
      .select("question, times, answered, last_at")
      .eq("answered", answered)
      .order("times", { ascending: false })
      .order("last_at", { ascending: false })
      .limit(50);
  const [missing, answered] = await Promise.all([top(false), top(true)]);

  return (
    <div>
      <h1 className="text-3xl font-semibold">Ask questions</h1>
      <p className="mt-1 text-muted-foreground">What students type on /ask. No names are kept.</p>
      {missing.error || answered.error ? <p className="mt-4">Couldn&apos;t load the questions.</p> : null}
      <List title="We could not answer" rows={missing.data ?? []} />
      <List title="Answered" rows={answered.data ?? []} />
    </div>
  );
}

function List({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <section className="mt-8">
      <h2 className="text-2xl font-semibold">{title}</h2>
      {rows.length ? (
        <ol className="mt-3 divide-y rounded-xl border-2">
          {rows.map((row) => (
            <li key={row.question} className="flex items-baseline gap-3 px-3 py-2">
              <span className="w-10 shrink-0 font-semibold tabular-nums">{row.times}×</span>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{row.question}</span>
              <span className="shrink-0 text-sm text-muted-foreground">{row.last_at.slice(0, 10)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-2 text-muted-foreground">Nothing yet.</p>
      )}
    </section>
  );
}
