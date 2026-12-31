import { resolveReward, settlePayout } from "@/app/admin/actions";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { ago } from "@/components/admin/period-nav";
import { StatCard } from "@/components/admin/stat";
import { Button } from "@/components/ui/button";
import { moneyPage } from "@/lib/admin/money";
import { pickWindow } from "@/lib/admin/pick-window";
import { naira } from "@/lib/admin/premium";
import { inWindow, type WindowParams } from "@/lib/admin/window";

export default function AdminMoneyPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <ToPay searchParams={searchParams} />
    </AdminPage>
  );
}

async function ToPay({ searchParams }: { searchParams: WindowParams }) {
  const w = await pickWindow(searchParams, "30d");
  const result = await moneyPage(w);
  const head = <PageHead title="Money" question="What came in, and what do I owe?" at={result?.at ?? null} section="money" path="/admin/money" window={w} />;
  if (!result) {
    return (
      <div className="space-y-5">
        {head}
        <LoadFailed what="the money" />
      </div>
    );
  }
  const m = result.data;
  const when = inWindow(w);
  const now = m.payouts.reduce((n, p) => n + p.kobo, 0) + m.rewards.reduce((n, r) => n + r.naira * 100, 0);
  const jobs = m.payouts.length + m.rewards.length;

  return (
    <div className="space-y-5">
      {head}
      <section aria-label="Totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Came in" value={naira(m.in_kobo)} note={`${m.in_count} Premium ${m.in_count === 1 ? "payment" : "payments"} ${when}`} />
        <StatCard label="Paid out" value={naira(m.out_kobo)} note={`${m.out_count} ${m.out_count === 1 ? "payment" : "payments"} ${when}`} />
        <StatCard label="To pay now" value={naira(now)} note={jobs ? `${jobs} ${jobs === 1 ? "request" : "requests"}, below` : "nobody is waiting"} />
        <StatCard label="Owed later" value={naira(m.later_kobo)} note="ambassadors have earned it but not asked for it" />
      </section>

      <AdminCard title={`Ambassador payouts (${m.payouts.length})`} sub={m.payouts.length ? "Oldest first. Send the money, then mark it paid so it shows on their dashboard." : "No ambassador is waiting to be paid."}>
        {m.payouts.length ? (
          <ul className="mt-2 divide-y">
            {m.payouts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold">
                    {naira(p.kobo)} to {p.name}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {p.email}, asked {ago(p.at)}
                  </p>
                </div>
                <form action={settlePayout}>
                  <input type="hidden" name="id" value={p.id} />
                  <Button type="submit" size="lg">
                    I&apos;ve paid {naira(p.kobo)}
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        ) : null}
      </AdminCard>

      <AdminCard title={`Airtime and data (${m.rewards.length})`} sub={m.rewards.length ? "Oldest first. Send it to the number and network shown, then press Paid. Return points gives the student their points back." : "No student is waiting for a reward."}>
        {m.rewards.length ? (
          <ul className="mt-2 divide-y">
            {m.rewards.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold">
                    ₦{r.naira.toLocaleString("en-NG")} {r.network.toUpperCase()} {r.kind} to <span className="tabular-nums">{r.phone}</span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {r.name}, asked {ago(r.at)}
                  </p>
                </div>
                <form action={resolveReward} className="flex gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <Button type="submit" size="lg" name="status" value="paid">
                    Paid
                  </Button>
                  <Button type="submit" size="lg" variant="outline" name="status" value="rejected">
                    Return points
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        ) : null}
      </AdminCard>
    </div>
  );
}
