import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { ago, Stat, Th } from "@/components/admin/period-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { WindowNav } from "@/components/admin/window-nav";
import { adminRpc } from "@/lib/admin/data";
import { inWindow, readWindow, windowArgs, type WindowParams } from "@/lib/admin/window";
import { accountLabel } from "@/lib/auth/phone";

interface Usage {
  totals: {
    phones: number;
    ever: number;
    new: number;
    students: number;
    rounds_started: number;
    rounds_finished: number;
    questions: number;
    games: number;
    subscribe_taps: number;
  };
  steps: { opened: number; signed_in: number; finished: number; returned: number };
  reach: { practised: number; on_app: number; can_notify: number };
  people: { id: string; name: string | null; email: string | null; days: number; rounds: number; questions: number; games: number; last_seen: string; version: string | null }[];
  modes: { mode: string; started: number; finished: number }[];
  screens: { screen: string; phones: number; views: number }[];
  versions: { platform: string; version: string; phones: number }[];
  daily: { day: string; phones: number; rounds: number }[];
}

export default function AdminAppPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <AppData searchParams={searchParams} />
    </AdminPage>
  );
}

const day = new Intl.DateTimeFormat("en-NG", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

/** The names the app sends, said the way the owner would say them. Anything new shows as sent. */
const SCREEN: Record<string, string> = {
  home: "Practice (home)",
  session: "Answering questions",
  results: "Results",
  review: "Review",
  path: "Topics",
  read: "Read",
  read_subject: "Read: a subject",
  lesson: "A lesson",
  games: "Games",
  games_world: "Games: a world",
  games_topic: "Games: a topic",
  game: "Playing a game",
  progress: "My progress",
  progress_subject: "My progress: a subject",
  leaderboard: "Ranks",
  plan: "Study plan",
  plan_topic: "Study plan: a topic",
  setup_mock: "Setting up a mock",
  setup_subject: "Setting up subject practice",
  setup_timed: "Setting up timed practice",
  downloads: "Downloads",
  study: "Study timer",
};
/** Seen once on the way in. Listed apart so they do not bury what students actually use. */
const ENTRY = ["welcome", "tour", "signin", "account", "onboarding"];
const screenName = (s: string) => SCREEN[s] ?? (s.charAt(0).toUpperCase() + s.slice(1)).replaceAll("_", " ");
const MODE: Record<string, string> = { quick_five: "Quick Five", subject: "Subject practice", timed: "Timed practice", mock: "Mock exam" };

/** Newest first: "1.10.0" is above "1.9.0". */
const byVersion = (a: { version: string }, b: { version: string }) => b.version.localeCompare(a.version, undefined, { numeric: true });

async function AppData({ searchParams }: { searchParams: WindowParams }) {
  const w = readWindow(await searchParams, "30d");
  const result = await adminRpc<Usage>("admin_app_window", windowArgs(w));
  const header = (
    <div className="flex flex-wrap items-center gap-3">
      <div>
        <h1 className="text-3xl font-semibold">Phone app</h1>
        <p className="text-muted-foreground">Who has the app, and do they use it?</p>
      </div>
      <RefreshButton at={result?.at} />
      <WindowNav path="/admin/app" window={w} />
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
  const when = inWindow(w);
  const versions = [...u.versions].sort(byVersion);
  const latest = versions[0]?.version;
  const behind = versions.filter((v) => v.version !== latest).reduce((n, v) => n + v.phones, 0);
  const steps: [string, number][] = [
    ["Opened the app", u.steps.opened],
    ["Signed in", u.steps.signed_in],
    ["Finished a round or a game", u.steps.finished],
    ["Did that and opened it on another day", u.steps.returned],
  ];

  return (
    <div className="space-y-5">
      {header}
      {t.phones === 0 ? <p className="text-muted-foreground">No phone used the app {when}.</p> : null}

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Phones" value={t.phones} note={`used it ${when} · ${t.ever} in ${w.season}`} />
        <Stat label="New phones" value={t.new} note={`first opened ${when}`} />
        <Stat label="Members on the app" value={`${pct(u.reach.on_app, u.reach.practised)}%`} note={`${u.reach.on_app} of ${u.reach.practised} who practised ${when}`} />
        <Stat label="Can be notified" value={u.reach.can_notify} note="members whose phone accepts notifications" />
        <Stat label="Rounds finished" value={t.rounds_finished} note={`of ${t.rounds_started} started`} />
        <Stat label="Questions answered" value={t.questions} note="on the app" />
        <Stat label="Games played" value={t.games} note="on the app" />
        <Stat label="Tapped Subscribe" value={t.subscribe_taps} note="phones" />
      </section>

      <AdminCard title="Who uses the app" sub={`Signed-in students ${when}, latest first.`}>
        {u.people.length ? (
          <table className="mt-2 w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b text-muted-foreground">
              <tr>
                <Th>Student</Th>
                <Th right>Days used</Th>
                <Th right>Rounds</Th>
                <Th right>Questions</Th>
                <Th right>Games</Th>
                <Th>Last seen</Th>
                <Th>Version</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {u.people.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2">
                    <span className="font-semibold">{p.name ?? "No name"}</span>
                    <span className="block text-xs text-muted-foreground">{p.email ? accountLabel(p.email) : "No contact"}</span>
                  </td>
                  <td className="px-3 py-2 text-right font-semibold">{p.days}</td>
                  <td className="px-3 py-2 text-right">{p.rounds}</td>
                  <td className="px-3 py-2 text-right">{p.questions}</td>
                  <td className="px-3 py-2 text-right">{p.games}</td>
                  <td className="px-3 py-2">{ago(p.last_seen)}</td>
                  <td className="px-3 py-2">{p.version ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">No signed-in student used the app {when}.</p>
        )}
      </AdminCard>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <AdminCard title="Where phones drop off" sub={`Phones ${when}.`}>
          <ul className="mt-2 divide-y text-sm">
            {steps.map(([label, n]) => (
              <li key={label} className="flex items-baseline justify-between gap-3 py-2">
                <span>{label}</span>
                <span className="font-display text-lg font-semibold">{n}</span>
              </li>
            ))}
          </ul>
        </AdminCard>

        <AdminCard title="Ways of practising" sub="Rounds on the app.">
          {u.modes.length ? (
            <table className="mt-2 w-full text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  <Th>Way</Th>
                  <Th right>Started</Th>
                  <Th right>Finished</Th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {u.modes.map((m) => (
                  <tr key={m.mode}>
                    <td className="px-3 py-1.5">{MODE[m.mode] ?? screenName(m.mode)}</td>
                    <td className="px-3 py-1.5 text-right font-semibold">{m.started}</td>
                    <td className="px-3 py-1.5 text-right">{m.finished}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No rounds {when}.</p>
          )}
        </AdminCard>

        <Screens title="Pages used" rows={u.screens.filter((s) => !ENTRY.includes(s.screen))} />

        <div className="space-y-5">
          <Screens title="Getting in" rows={u.screens.filter((s) => ENTRY.includes(s.screen))} />

          <AdminCard title="App versions" sub={latest ? `${behind} of ${t.phones} phones are not on ${latest}, the newest seen.` : undefined}>
            <ul className="mt-1 divide-y text-sm">
              {versions.map((v) => (
                <li key={`${v.platform} ${v.version}`} className="flex justify-between py-1.5">
                  <span className="capitalize">
                    {v.platform} {v.version}
                  </span>
                  <span className="font-semibold">{v.phones}</span>
                </li>
              ))}
            </ul>
          </AdminCard>

          <AdminCard title="Day by day" sub="The latest days the app was used.">
            <table className="mt-2 w-full text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  <Th>Day</Th>
                  <Th right>Phones</Th>
                  <Th right>Rounds finished</Th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {u.daily.map((d) => (
                  <tr key={d.day}>
                    <td className="px-3 py-1.5">{day.format(new Date(d.day))}</td>
                    <td className="px-3 py-1.5 text-right font-semibold">{d.phones}</td>
                    <td className="px-3 py-1.5 text-right">{d.rounds}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminCard>
        </div>
      </div>
    </div>
  );
}

function Screens({ title, rows }: { title: string; rows: Usage["screens"] }) {
  return (
    <AdminCard title={title}>
      {rows.length ? (
        <table className="mt-2 w-full text-left text-sm">
          <thead className="border-b text-muted-foreground">
            <tr>
              <Th>Page</Th>
              <Th right>Phones</Th>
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
        <p className="mt-1 text-sm text-muted-foreground">No page views.</p>
      )}
    </AdminCard>
  );
}
