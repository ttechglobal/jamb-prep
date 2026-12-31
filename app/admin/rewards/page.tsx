import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { Th } from "@/components/admin/period-nav";
import { Person } from "@/components/admin/person";
import { StatCard } from "@/components/admin/stat";
import { accountLabel } from "@/lib/auth/phone";
import { adminRpc } from "@/lib/admin/data";

interface Page {
  paid_naira: number;
  points_held: number;
  inviters: number;
  friends: number;
  /** Missing until the database change of 12 Dec is applied. */
  opened?: number;
  who?: Inviter[];
}
interface Inviter {
  id: string;
  name: string;
  email: string | null;
  /** Taps on Share or Copy, counted from 12 Dec. */
  shares?: number;
  invited: number;
  practised: number;
  paid: number;
  points: number;
  friends: string[];
}

export default function AdminRewardsPage() {
  return (
    <AdminPage>
      <Data />
    </AdminPage>
  );
}

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

async function Data() {
  const result = await adminRpc<Page>("admin_rewards_page");
  const head = <PageHead title="Growth" question="Which students invite their friends?" at={result?.at ?? null} section="growth" path="/admin/rewards" />;
  if (!result) {
    return (
      <div className="space-y-5">
        {head}
        <LoadFailed what="the invites" />
      </div>
    );
  }
  const d = result.data;
  const tried = (w: Inviter) => Boolean(w.shares || w.invited || w.points);
  const trying = (d.who ?? []).filter(tried).sort((a, b) => b.invited - a.invited || (b.shares ?? 0) - (a.shares ?? 0));
  const looked = (d.who ?? []).filter((w) => !tried(w));
  return (
    <div className="space-y-5">
      {head}
      <section aria-label="Invites so far" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Opened Invite" value={d.opened ?? "–"} note="students who have a code" />
        <StatCard label="Brought a friend" value={d.inviters} note="students" />
        <StatCard label="Friends joined" value={d.friends} note="with a student's code" />
        <StatCard label="Points held" value={d.points_held.toLocaleString("en-NG")} note={`not yet turned into airtime. ${naira(d.paid_naira)} paid out so far`} />
      </section>

      {d.who ? (
        <AdminCard title="Who is inviting" sub="All time. A friend counts as joined once they sign up with the code, before any practice.">
          {trying.length ? (
            <table className="mt-2 w-full min-w-[40rem] text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  <Th>Student</Th>
                  <Th right>Shared</Th>
                  <Th right>Friends joined</Th>
                  <Th right>Practised</Th>
                  <Th right>Paid</Th>
                  <Th right>Points</Th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {trying.map((w) => (
                  <tr key={w.id}>
                    <td className="px-3 py-2">
                      <Person id={w.id} name={w.name} />
                      <span className="block text-xs text-muted-foreground">{w.email ? accountLabel(w.email) : ""}</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{w.shares ?? 0}</td>
                    <td className="px-3 py-2 text-right">
                      <span className="font-display text-lg font-semibold tabular-nums">{w.invited}</span>
                      {w.friends.length ? <span className="block text-xs text-muted-foreground">{w.friends.join(", ")}</span> : null}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{w.practised}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{w.paid}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{w.points.toLocaleString("en-NG")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Nobody has shared their code yet.</p>
          )}
          {looked.length ? (
            <details className="mt-3 border-t-2 pt-3">
              <summary className="cursor-pointer text-sm font-semibold">Opened Invite but did not share ({looked.length})</summary>
              <ul className="mt-2 grid gap-x-6 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {looked.map((w) => (
                  <li key={w.id} className="py-1.5">
                    <Person id={w.id} name={w.name} />
                    <span className="block text-xs text-muted-foreground">{w.email ? accountLabel(w.email) : ""}</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </AdminCard>
      ) : null}
    </div>
  );
}
