import { AdminPage } from "@/components/admin/gate";
import { AmbassadorsView, type AmbassadorRow } from "@/components/admin/ambassadors-view";
import { Stat } from "@/components/admin/period-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { TopAmbassadors, type Referral } from "@/components/admin/top-ambassadors";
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
  const db = adminDb();
  const [{ data, error }, referrals] = await Promise.all([db.rpc("admin_ambassadors"), loadReferrals(db)]);
  if (error || !data) return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the ambassadors. Press Refresh to try again.</p>
        <RefreshButton />
      </div>
    );
  const rows = data as AmbassadorRow[];
  const signups = rows.reduce((n, r) => n + r.signups, 0);
  const paid = rows.reduce((n, r) => n + r.paid, 0);
  const owed = rows.reduce((n, r) => n + Math.max(r.earned_kobo - r.paid_out_kobo, 0), 0);
  const requests = rows.filter((r) => r.requested_kobo > 0).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold">Ambassadors</h1>
        <RefreshButton />
      </div>
      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Ambassadors" value={rows.length} />
        <Stat label="Referred sign-ups" value={signups} note={`${paid} have paid`} />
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

/** Every referred sign-up as (ambassador, day joined). The database hands out 1,000 rows at a time. */
async function loadReferrals(db: ReturnType<typeof adminDb>): Promise<Referral[] | null> {
  const all: Referral[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("profiles")
      .select("id, referred_by, created_at")
      .not("referred_by", "is", null)
      .order("created_at")
      .order("id")
      .range(from, from + 999);
    if (error || !data) return null;
    all.push(...data.map((p) => ({ by: p.referred_by as string, at: p.created_at as string })));
    if (data.length < 1000) return all;
  }
}
