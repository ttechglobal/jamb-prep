import { AdminCard, Headline } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { AmbassadorsView, type AmbassadorRow } from "@/components/admin/ambassadors-view";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { TopAmbassadors, type Referral } from "@/components/admin/top-ambassadors";
import { adminRpc } from "@/lib/admin/data";

export default function AdminAmbassadorsPage() {
  return (
    <AdminPage>
      <Data />
    </AdminPage>
  );
}

/** Fewer students than this says little about whether they stay. */
const ENOUGH = 5;

/** Who brings the most, and whose students come back most often. */
function standsOut(rows: AmbassadorRow[]) {
  const most = [...rows].sort((a, b) => b.signups - a.signups)[0];
  if (!most?.signups) return null;
  const share = (r: AmbassadorRow) => (r.came_back ?? 0) / r.signups;
  const best = rows.filter((r) => r.signups >= ENOUGH && r.came_back).sort((a, b) => share(b) - share(a))[0];
  if (!best) return { title: `${most.name} brings the most students.`, text: `${most.signups} so far.` };
  return {
    title: best.id === most.id ? `${most.name} brings the most students, and they stay best.` : `${most.name} brings the most students. ${best.name}'s students stay best.`,
    text: `${most.came_back ?? 0} of ${most.name}'s ${most.signups} came back${best.id === most.id ? "." : `, and ${best.came_back} of ${best.name}'s ${best.signups}.`}`,
  };
}

async function Data() {
  // One call for the list and the boards. The people behind each ambassador load when one is opened.
  const result = await adminRpc<{ rows: AmbassadorRow[]; referrals: Referral[] }>("admin_ambassadors_page");
  const head = <PageHead title="Growth" question="Which ambassadors bring students who stay?" at={result?.at ?? null} section="growth" path="/admin/ambassadors" />;
  if (!result) {
    return (
      <div className="space-y-5">
        {head}
        <LoadFailed what="the ambassadors" />
      </div>
    );
  }
  const { rows, referrals } = result.data;
  const top = standsOut(rows);

  return (
    <div className="space-y-5">
      {head}
      {rows.length ? (
        <>
          {top ? <Headline {...top} /> : null}
          <AmbassadorsView rows={rows} />
          <details>
            <summary className="cursor-pointer font-semibold">Top ambassadors by week and month, to share</summary>
            <div className="mt-3 max-w-md">
              <TopAmbassadors names={Object.fromEntries(rows.map((r) => [r.id, r.name]))} referrals={referrals} />
            </div>
          </details>
        </>
      ) : (
        <AdminCard title="No ambassadors yet" sub="They sign up at /ambassador/signup." />
      )}
    </div>
  );
}
