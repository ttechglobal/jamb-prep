import { AdminPage } from "@/components/admin/gate";
import { AmbassadorsView, type AmbassadorRow } from "@/components/admin/ambassadors-view";
import { Stat } from "@/components/admin/period-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { TopAmbassadors, type Referral } from "@/components/admin/top-ambassadors";
import { adminRpc } from "@/lib/admin/data";
import { naira } from "@/lib/admin/premium";

export default function AdminAmbassadorsPage() {
  return (
    <AdminPage>
      <Data />
    </AdminPage>
  );
}

async function Data() {
  // One call for the list and the boards. The people behind each ambassador load when one is opened.
  const result = await adminRpc<{ rows: AmbassadorRow[]; referrals: Referral[] }>("admin_ambassadors_page");
  if (!result) return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the ambassadors. Press Refresh to try again.</p>
        <RefreshButton />
      </div>
    );
  const { rows, referrals } = result.data;
  const practised = rows.reduce((n, r) => n + r.practised, 0);
  const signups = rows.reduce((n, r) => n + r.signups, 0);
  const paid = rows.reduce((n, r) => n + r.paid, 0);
  const owed = rows.reduce((n, r) => n + Math.max(r.earned_kobo - r.paid_out_kobo, 0), 0);
  const requests = rows.filter((r) => r.requested_kobo > 0).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold">Ambassadors</h1>
        <RefreshButton at={result.at} />
      </div>
      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Ambassadors" value={rows.length} />
        <Stat label="Referred sign-ups" value={signups} note={`${paid} have paid`} />
        <Stat label="Practised" value={practised} note="answered 5 or more questions" />
        <Stat label="Commission owed" value={naira(owed)} note="20% of what referred students paid, less payouts" />
        <Stat label="Payout requests" value={requests} note={requests ? "waiting to be paid" : "none waiting"} />
      </section>

      {rows.length ? (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0">
            <AmbassadorsView rows={rows} />
          </div>
          <TopAmbassadors names={Object.fromEntries(rows.map((r) => [r.id, r.name]))} referrals={referrals} />
        </div>
      ) : (
        <p className="text-muted-foreground">No ambassadors yet. They sign up at /ambassador/signup.</p>
      )}
    </div>
  );
}
