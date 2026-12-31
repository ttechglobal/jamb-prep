import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { formatDate, Th } from "@/components/admin/period-nav";
import { moneyPage } from "@/lib/admin/money";
import { pickWindow } from "@/lib/admin/pick-window";
import { naira } from "@/lib/admin/premium";
import { inWindow, type WindowParams } from "@/lib/admin/window";

export default function AdminPaidOutPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <PaidOut searchParams={searchParams} />
    </AdminPage>
  );
}

async function PaidOut({ searchParams }: { searchParams: WindowParams }) {
  const w = await pickWindow(searchParams, "30d");
  const result = await moneyPage(w);
  const m = result?.data;
  return (
    <div className="space-y-5">
      <PageHead title="Money" question="What have I paid out, and to whom?" at={result?.at ?? null} section="money" path="/admin/money/out" window={w} />
      {m ? (
        <AdminCard title={`${naira(m.out_kobo)} ${inWindow(w)}`} sub="Ambassador payouts and student rewards, latest first.">
          {m.paid_out.length ? (
            <table className="mt-2 w-full min-w-[34rem] text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  <Th>Paid to</Th>
                  <Th>For</Th>
                  <Th right>Amount</Th>
                  <Th>Date</Th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {m.paid_out.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-semibold">{p.name}</td>
                    <td className="px-3 py-2">
                      {p.kind === "payout" ? "Ambassador payout" : "Student reward"}
                      {p.detail ? <span className="block text-xs text-muted-foreground">{p.detail}</span> : null}
                    </td>
                    <td className="px-3 py-2 text-right font-display text-lg font-semibold tabular-nums">{naira(p.kobo)}</td>
                    <td className="px-3 py-2">{formatDate(p.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Nothing was paid out {inWindow(w)}.</p>
          )}
        </AdminCard>
      ) : (
        <LoadFailed what="the payouts" />
      )}
    </div>
  );
}
