import { resolveReward } from "@/app/admin/actions";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { formatDate } from "@/components/admin/period-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { Button } from "@/components/ui/button";
import { accountLabel } from "@/lib/auth/phone";
import { adminRpc } from "@/lib/admin/data";

interface Req {
  id: string;
  name: string;
  kind: string;
  network: string;
  phone: string;
  naira: number;
  points?: number;
  status?: string;
  at: string;
}
interface Page {
  pending: Req[];
  recent: Req[];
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
  if (!result) {
    return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the rewards. Press Refresh to try again. If this is new, the database change may not be applied yet.</p>
        <RefreshButton />
      </div>
    );
  }
  const d = result.data;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Rewards</h1>
          <p className="text-muted-foreground">Send the airtime or data, then mark it paid.</p>
        </div>
        <RefreshButton at={result.at} />
      </div>

      <AdminCard
        title={d.pending.length ? `${d.pending.length} to pay` : "Nothing to pay"}
        sub="Oldest first. Send it to the number shown on the network named, then press Paid. Return gives the student their points back."
      >
        {d.pending.length ? (
          <ul className="mt-2 divide-y">
            {d.pending.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {naira(r.naira)} {r.network.toUpperCase()} {r.kind} to <span className="tabular-nums">{r.phone}</span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {r.name}, asked {formatDate(r.at)}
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

      <AdminCard title="So far" sub="Points are only ever a promise until you pay them out.">
        <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {(
            [
              ["Opened Invite", d.opened === undefined ? "–" : String(d.opened)],
              ["Paid out", naira(d.paid_naira)],
              ["Points students hold", d.points_held.toLocaleString("en-NG")],
              ["Students inviting", String(d.inviters)],
              ["Friends invited", String(d.friends)],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-xl bg-muted p-3">
              <dd className="font-display text-2xl font-semibold">{value}</dd>
              <dt className="text-xs text-muted-foreground">{label}</dt>
            </div>
          ))}
        </dl>
      </AdminCard>

      {d.who ? (
        <AdminCard title="Who is inviting" sub="Everyone who has opened Invite. A friend shows as joined as soon as they sign up with the code, before any practice.">
          {d.who.length ? (
            <ul className="mt-2 divide-y">
              {d.who.map((w) => (
                <li key={w.id} className="py-3">
                  <p className="font-semibold">
                    {w.name} <span className="text-sm font-normal text-muted-foreground">{w.email ? accountLabel(w.email) : ""}</span>
                  </p>
                  <p className="text-sm">
                    Shared {w.shares ?? 0} {w.shares === 1 ? "time" : "times"}. {w.invited} {w.invited === 1 ? "friend" : "friends"} joined, {w.practised} practised, {w.paid} paid. {w.points.toLocaleString("en-NG")} points.
                  </p>
                  <p className="text-sm text-muted-foreground">{w.friends.join(", ")}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Nobody has opened Invite yet.</p>
          )}
        </AdminCard>
      ) : null}

      {d.recent.length ? (
        <AdminCard title="Recently settled">
          <table className="mt-2 w-full min-w-[30rem] text-left text-sm">
            <tbody className="divide-y">
              {d.recent.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-semibold">{r.name}</td>
                  <td className="px-3 py-2">
                    {naira(r.naira)} {r.network.toUpperCase()} {r.kind}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{r.phone}</td>
                  <td className="px-3 py-2">{r.status === "paid" ? "Paid" : "Returned"}</td>
                  <td className="px-3 py-2 text-muted-foreground">{formatDate(r.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </AdminCard>
      ) : null}
    </div>
  );
}
