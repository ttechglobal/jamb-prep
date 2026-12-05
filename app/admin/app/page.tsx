import { AdminPage } from "@/components/admin/gate";
import { PeriodNav, periodFrom, Stat, Th } from "@/components/admin/period-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { adminRpc } from "@/lib/admin/data";

interface Screen {
  screen: string;
  phones: number;
  views: number;
}
interface Usage {
  totals: {
    installs: number;
    active_today: number;
    active_7d: number;
    active: number;
    signed_in: number;
    rounds_started: number;
    rounds_finished: number;
    questions: number;
    games: number;
    subscribe_taps: number;
  };
  new_installs: number;
  screens: Screen[];
  school_screens: Screen[];
  versions: { platform: string; version: string; installs: number }[];
  daily: { day: string; active: number; rounds: number }[];
}

type Params = Promise<{ days?: string }>;

export default function AdminAppPage({ searchParams }: { searchParams: Params }) {
  return (
    <AdminPage>
      <AppData searchParams={searchParams} />
    </AdminPage>
  );
}

const day = new Intl.DateTimeFormat("en-NG", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** "setup_quick" reads as "Setup quick". */
const screenName = (s: string) => (s.charAt(0).toUpperCase() + s.slice(1)).replaceAll("_", " ");

async function AppData({ searchParams }: { searchParams: Params }) {
  const days = periodFrom((await searchParams).days);
  const result = await adminRpc<Usage>("admin_app_usage", { p_days: days });
  const header = (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="text-3xl font-semibold">Mobile app</h1>
      <RefreshButton at={result?.at} />
      <PeriodNav href="/admin/app" days={days} />
    </div>
  );
  if (!result) {
    return (
      <div className="space-y-5">
        {header}
        <p role="alert">Couldn&apos;t load the app numbers. Press Refresh to try again. If this is new, the database change may not be applied yet.</p>
      </div>
    );
  }
  const u = result.data;
  const t = u.totals;

  return (
    <div className="space-y-5">
      {header}
      {t.installs === 0 ? <p className="text-muted-foreground">Nothing has arrived from the student app yet. Numbers appear once a phone with tracking sends them.</p> : null}

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Phones" value={t.active} note={`used it in the last ${days} days · ${t.installs} ever`} />
        <Stat label="Active today" value={t.active_today} note={`${t.active_7d} in the last 7 days`} />
        <Stat label="New" value={u.new_installs} note={`first seen in the last ${days} days`} />
        <Stat label="Signed in" value={t.signed_in} note="students with an account" />
        <Stat label="Rounds finished" value={t.rounds_finished} note={`of ${t.rounds_started} started`} />
        <Stat label="Questions answered" value={t.questions} note={`last ${days} days`} />
        <Stat label="Games played" value={t.games} note={`last ${days} days`} />
        <Stat label="Tapped Subscribe" value={t.subscribe_taps} note="phones" />
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Screens title="Pages used" rows={u.screens} who="Phones" />
        <div className="space-y-5">
          <section className="game-card overflow-x-auto p-4" aria-labelledby="days-t">
            <h2 id="days-t" className="text-lg font-semibold">Day by day</h2>
            <table className="mt-2 w-full text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  <Th>Day</Th>
                  <Th right>Phones</Th>
                  <Th right>Rounds</Th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {[...u.daily]
                  .reverse()
                  .slice(0, 14)
                  .map((d) => (
                    <tr key={d.day}>
                      <td className="px-3 py-1.5">{day.format(new Date(d.day))}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">{d.active}</td>
                      <td className="px-3 py-1.5 text-right">{d.rounds}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </section>

          {u.versions.length ? (
            <section className="game-card p-4" aria-labelledby="versions-t">
              <h2 id="versions-t" className="text-lg font-semibold">App versions</h2>
              <ul className="mt-1 divide-y text-sm">
                {u.versions.map((v) => (
                  <li key={`${v.platform} ${v.version}`} className="flex justify-between py-1.5">
                    <span className="capitalize">
                      {v.platform} {v.version}
                    </span>
                    <span className="font-semibold">{v.installs}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>

      {u.school_screens.length ? <Screens title="Pages used on school computers" rows={u.school_screens} who="Computers" /> : null}
    </div>
  );
}

function Screens({ title, rows, who }: { title: string; rows: Screen[]; who: string }) {
  return (
    <section className="game-card overflow-x-auto p-4" aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {rows.length ? (
        <table className="mt-2 w-full text-left text-sm">
          <thead className="border-b text-muted-foreground">
            <tr>
              <Th>Page</Th>
              <Th right>{who}</Th>
              <Th right>Views</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.screen}>
                <td className="px-3 py-1.5">{screenName(r.screen)}</td>
                <td className="px-3 py-1.5 text-right font-semibold">{r.phones}</td>
                <td className="px-3 py-1.5 text-right">{r.views}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">No page views yet.</p>
      )}
    </section>
  );
}
