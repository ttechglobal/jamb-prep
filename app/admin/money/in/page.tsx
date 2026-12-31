import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { formatDate, Th } from "@/components/admin/period-nav";
import { Person } from "@/components/admin/person";
import { moneyPage } from "@/lib/admin/money";
import { pickWindow } from "@/lib/admin/pick-window";
import { naira } from "@/lib/admin/premium";
import { cameFrom } from "@/lib/admin/source";
import { inWindow, type WindowParams } from "@/lib/admin/window";
import { accountLabel } from "@/lib/auth/phone";

export default function AdminPaymentsPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <Payments searchParams={searchParams} />
    </AdminPage>
  );
}

async function Payments({ searchParams }: { searchParams: WindowParams }) {
  const w = await pickWindow(searchParams, "30d");
  const result = await moneyPage(w);
  const m = result?.data;
  return (
    <div className="space-y-5">
      <PageHead title="Money" question="Who paid for Premium, and who brought them?" at={result?.at ?? null} section="money" path="/admin/money/in" window={w} />
      {m ? (
        <AdminCard title={`${naira(m.in_kobo)} ${inWindow(w)}`} sub="To add a payment, find the student and press Mark as paid.">
          {m.payments.length ? (
            <table className="mt-2 w-full min-w-[40rem] text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  <Th>Student</Th>
                  <Th right>Amount</Th>
                  <Th>Paid</Th>
                  <Th>Premium ends</Th>
                  <Th>Came from</Th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {m.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2">
                      <Person id={p.user_id} name={p.name} />
                      <span className="block text-xs text-muted-foreground">{p.email ? accountLabel(p.email) : "No contact"}</span>
                    </td>
                    <td className="px-3 py-2 text-right font-display text-lg font-semibold tabular-nums">{naira(p.kobo)}</td>
                    <td className="px-3 py-2">{formatDate(p.at)}</td>
                    <td className="px-3 py-2">{p.premium_until ? formatDate(p.premium_until) : "Removed"}</td>
                    <td className="px-3 py-2">{cameFrom(p.source, p.by_name)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Nobody paid {inWindow(w)}.</p>
          )}
        </AdminCard>
      ) : (
        <LoadFailed what="the payments" />
      )}
    </div>
  );
}
