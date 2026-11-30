import { AdminPage } from "@/components/admin/gate";
import { AmbassadorsView, type AmbassadorRow } from "@/components/admin/ambassadors-view";
import { Stat } from "@/components/admin/period-nav";
import { adminDb } from "@/lib/admin/auth";
import { naira } from "@/lib/admin/premium";

export default function AdminAmbassadorsPage() {
  return (
    <AdminPage>
      <Data />
    </AdminPage>
  );
}

async function Data() {
  // One call for the list. The people behind each ambassador load when one is opened.
  const { data, error } = await adminDb().rpc("admin_ambassadors");
  if (error || !data) return <p role="alert">Couldn&apos;t load the ambassadors. Refresh to try again.</p>;
  const rows = data as AmbassadorRow[];
  const signups = rows.reduce((n, r) => n + r.signups, 0);
  const paid = rows.reduce((n, r) => n + r.paid, 0);
  const owed = rows.reduce((n, r) => n + Math.max(r.earned_kobo - r.paid_out_kobo, 0), 0);
  const requests = rows.filter((r) => r.requested_kobo > 0).length;

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold">Ambassadors</h1>
      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Ambassadors" value={rows.length} />
        <Stat label="Referred sign-ups" value={signups} note={`${paid} have paid`} />
        <Stat label="Commission owed" value={naira(owed)} note="20% of what referred students paid, less payouts" />
        <Stat label="Payout requests" value={requests} note={requests ? "waiting to be paid" : "none waiting"} />
      </section>

      {rows.length ? <AmbassadorsView rows={rows} /> : <p className="text-muted-foreground">No ambassadors yet. They sign up at /ambassador/signup.</p>}
    </div>
  );
}
