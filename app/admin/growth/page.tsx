import { AdminCard, Headline } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { Th } from "@/components/admin/period-nav";
import { Funnel, share } from "@/components/admin/stat";
import { adminRpc } from "@/lib/admin/data";
import { pickWindow } from "@/lib/admin/pick-window";
import { SOURCE, type Source } from "@/lib/admin/source";
import { beforeWindow, inWindow, windowArgs, type WindowParams } from "@/lib/admin/window";

interface Growth {
  joined: number;
  joined_before: number | null;
  sources: { source: Source; joined: number; practised: number; came_back: number; paid: number }[];
  funnel: { step: string; visitors: number }[];
}

export default function AdminGrowthPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <Sources searchParams={searchParams} />
    </AdminPage>
  );
}

const of = (n: number, all: number) => (all ? `${n} (${share(n, all)}%)` : `${n}`);

async function Sources({ searchParams }: { searchParams: WindowParams }) {
  const w = await pickWindow(searchParams, "30d");
  const result = await adminRpc<Growth>("admin_growth", windowArgs(w));
  const head = <PageHead title="Growth" question="Who brings students who stay?" at={result?.at ?? null} section="growth" path="/admin/growth" window={w} />;
  if (!result) {
    return (
      <div className="space-y-5">
        {head}
        <LoadFailed what="the numbers" />
      </div>
    );
  }
  const g = result.data;
  const when = inWindow(w);
  const top = g.sources[0];
  const most = Math.max(1, ...g.sources.map((s) => s.joined));

  return (
    <div className="space-y-5">
      {head}
      <Headline
        title={g.joined ? `${g.joined} new ${g.joined === 1 ? "member" : "members"} ${when}` : `No new members ${when}`}
        text={[
          top && g.joined >= 5 ? `${share(top.joined, g.joined)}% ${top.source === "direct" ? "came directly" : `came through ${SOURCE[top.source].toLowerCase()}`}.` : "",
          g.joined_before !== null ? `${g.joined_before} joined ${w.range === "today" ? "yesterday" : `in the ${beforeWindow(w)}`}.` : "",
        ]
          .filter(Boolean)
          .join(" ")}
      />

      <AdminCard title="Where they came from" sub="Members who joined in this time, each counted once. Came back means they practised on a second day.">
        {g.sources.length ? (
          <table className="mt-2 w-full min-w-[36rem] text-left text-sm">
            <thead className="border-b text-muted-foreground">
              <tr>
                <Th>Source</Th>
                <Th>Joined</Th>
                <Th right>Practised</Th>
                <Th right>Came back</Th>
                <Th right>Paid</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {g.sources.map((s) => (
                <tr key={s.source}>
                  <th scope="row" className="px-3 py-2.5 font-semibold">
                    {SOURCE[s.source]}
                  </th>
                  <td className="w-1/3 px-3 py-2.5">
                    <span className="flex items-center gap-2">
                      <span className="w-8 shrink-0 text-right font-display text-lg font-semibold tabular-nums">{s.joined}</span>
                      <span aria-hidden className="h-3 flex-1 rounded-full bg-muted">
                        <span className="block h-3 rounded-full bg-primary" style={{ width: `${Math.max(3, (s.joined / most) * 100)}%` }} />
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{of(s.practised, s.joined)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{of(s.came_back, s.joined)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{s.paid}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Nobody joined in this time.</p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          A student who used someone&apos;s code counts under that person, even if they first came for a mock. Monthly mock means they first opened the app to sit one.
        </p>
      </AdminCard>

      <AdminCard title="Where sign-up loses people" sub={`Visitors ${when}. The biggest drop is marked.`}>
        <Funnel steps={g.funnel.map((s) => ({ label: s.step, value: s.visitors }))} />
      </AdminCard>
    </div>
  );
}
