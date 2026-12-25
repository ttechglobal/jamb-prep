import { AdminCard, Headline } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { Th } from "@/components/admin/period-nav";
import { WindowNav } from "@/components/admin/window-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { adminRpc } from "@/lib/admin/data";
import type { Feature, Home, Install } from "@/lib/admin/home";
import { inWindow, readWindow, windowArgs, type WindowParams } from "@/lib/admin/window";

/** Below this many students, a part is only listed by name and a percentage is not worth reading. */
const ENOUGH = 10;
/** Install and reminder numbers are shown once this many members have been asked. */
const ASKED = 20;

const LABEL: Record<string, string> = {
  quick_five: "Quick Five",
  topics: "All topics",
  subject: "Subject practice",
  timed: "Timed practice",
  mock: "Mock exam",
  plan: "Study plan",
  profile: "Profile",
  lessons: "Lessons (Read)",
  games: "Games",
  novel: "JAMB novel",
  quiz: "Community quiz",
  ranks: "Ranks",
  progress: "My progress",
};
const name = (f: string) => LABEL[f] ?? f;
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

type Params = WindowParams;

export default function AdminUsagePage({ searchParams }: { searchParams: Params }) {
  return (
    <AdminPage>
      <UsageData searchParams={searchParams} />
    </AdminPage>
  );
}

async function UsageData({ searchParams }: { searchParams: Params }) {
  const w = readWindow(await searchParams, "7d");
  const result = await adminRpc<Home>("admin_home_window", windowArgs(w));
  const header = (
    <div className="flex flex-wrap items-center gap-3">
      <div>
        <h1 className="text-3xl font-semibold">Usage</h1>
        <p className="text-muted-foreground">What do students use, and where do they drop?</p>
      </div>
      <RefreshButton at={result?.at} />
      <WindowNav path="/admin/usage" window={w} />
    </div>
  );
  if (!result) {
    return (
      <div className="space-y-5">
        {header}
        <p role="alert">Couldn&apos;t load the numbers. Press Refresh to try again. If this is new, the database change may not be applied yet.</p>
      </div>
    );
  }
  const { funnel, install } = result.data;
  // The study plan is hidden from students, so its old rounds would only mislead here.
  const features = result.data.features.filter((f) => f.feature !== "plan");
  const when = inWindow(w);

  return (
    <div className="space-y-5">
      {header}
      <TopLine features={features} when={when} />
      <Parts features={features} when={when} />
      <SignUp steps={funnel} when={when} />
      <InstallAndReminders data={install} />
    </div>
  );
}

function TopLine({ features, when }: { features: Feature[]; when: string }) {
  const top = [...features].sort((a, b) => b.people - a.people)[0];
  if (!top || top.people < ENOUGH) return null;
  const quick = features.find((f) => f.feature === "quick_five");
  const left = quick && quick.started >= ENOUGH ? quick.unanswered / quick.started : 0;
  return (
    <Headline
      title={`${name(top.feature)} is what students use most.`}
      text={
        left >= 0.15
          ? `1 in ${Math.round(1 / left)} Quick Fives is left before the first answer. Fixing that start matters more than any new feature.`
          : `${top.people} people used it ${when}.`
      }
    />
  );
}

function Parts({ features, when }: { features: Feature[]; when: string }) {
  const rows = features.filter((f) => f.people >= ENOUGH).sort((a, b) => b.people - a.people);
  const few = features.filter((f) => f.people < ENOUGH).sort((a, b) => b.people - a.people);
  const most = Math.max(1, ...rows.map((r) => r.people));

  return (
    <AdminCard title="Parts of the app" sub={`Used ${when}, guests included.`}>
      {rows.length ? (
        <table className="mt-2 w-full min-w-[34rem] text-sm">
          <thead className="border-b text-left text-muted-foreground">
            <tr>
              <Th>Part</Th>
              <Th>People</Th>
              <Th right>Finished</Th>
              <Th right>Left before answering</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.feature}>
                <th scope="row" className="px-3 py-2 text-left font-semibold">
                  {name(r.feature)}
                </th>
                <td className="w-1/2 px-3 py-2">
                  <span className="flex items-center gap-2">
                    <span className="w-8 shrink-0 text-right font-display text-lg font-semibold">{r.people}</span>
                    <span aria-hidden className="h-3 flex-1 rounded-full bg-muted">
                      <span className="block h-3 rounded-full bg-primary" style={{ width: `${Math.max(3, (r.people / most) * 100)}%` }} />
                    </span>
                  </span>
                </td>
                <td className="px-3 py-2 text-right font-semibold">{r.started ? `${pct(r.finished, r.started)}%` : "–"}</td>
                <td className="px-3 py-2 text-right">{r.started && r.feature !== "lessons" ? `${pct(r.unanswered, r.started)}%` : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">No part has been used by {ENOUGH} people in this period.</p>
      )}
      {few.length ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Under {ENOUGH} people: {few.map((f) => `${name(f.feature)} ${f.people}`).join(", ")}.
        </p>
      ) : null}
    </AdminCard>
  );
}

function SignUp({ steps, when }: { steps: Home["funnel"]; when: string }) {
  const carry = steps.map((s, i) => (i && steps[i - 1].visitors ? pct(s.visitors, steps[i - 1].visitors) : null));
  const worst = carry.reduce<number>((w, c, i) => (c !== null && (w < 0 || c < carry[w]!) ? i : w), -1);

  return (
    <AdminCard
      title="Where sign-up loses people"
      sub={`Visitors ${when}.${worst > 0 ? ` The biggest drop is before "${steps[worst].step}".` : ""}`}
    >
      <table className="mt-2 w-full text-left text-sm">
        <thead className="border-b text-muted-foreground">
          <tr>
            <Th>Step</Th>
            <Th right>People</Th>
            <Th right>Carry on</Th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {steps.map((s, i) => (
            <tr key={s.step}>
              <td className="px-3 py-2">{s.step}</td>
              <td className="px-3 py-2 text-right font-display text-lg font-semibold">{s.visitors}</td>
              <td className={i === worst ? "px-3 py-2 text-right font-bold text-gold-ink" : "px-3 py-2 text-right"}>{carry[i] === null ? "–" : `${carry[i]}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </AdminCard>
  );
}

const since = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "Africa/Lagos" });

function InstallAndReminders({ data }: { data?: Install }) {
  const enough = data && Math.max(data.offered, data.asked) >= ASKED;
  if (!data || !enough) {
    return <AdminCard title="Install and reminders" sub={`Counting has only just begun, so there is nothing to compare yet. This shows once ${ASKED} members have been asked.`} />;
  }
  const c = data.compare;
  const steps: [string, number][] = [
    ["Saw the install prompt", data.offered],
    ["Tapped Install (an iPhone has no button to tap)", data.tapped],
    ["Installed or opened from the home screen", data.installed],
    ["Asked about reminders", data.asked],
    ["Turned reminders on", data.turned_on],
  ];
  return (
    <AdminCard title="Install and reminders" sub={data.since ? `Members, counted since ${since.format(new Date(data.since))}.` : undefined}>
      <ul className="mt-2 divide-y text-sm">
        {steps.map(([label, n]) => (
          <li key={label} className="flex items-baseline justify-between gap-3 py-2">
            <span>{label}</span>
            <span className="font-display text-lg font-semibold">{n}</span>
          </li>
        ))}
      </ul>
      {c.installed + c.other > 0 ? (
        <p className="mt-2 border-t-2 pt-3 text-sm">
          <b>Came back, installed:</b> {c.installed_back} of {c.installed}. <b>Not installed:</b> {c.other_back} of {c.other}.
        </p>
      ) : null}
    </AdminCard>
  );
}
