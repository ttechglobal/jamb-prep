import { AdminCard, Headline } from "@/components/admin/card";
import { Th } from "@/components/admin/period-nav";

/** What admin_shorts returns. */
export interface ShortsNumbers {
  funnel: { used: number; opened: number; one: number; five: number; ten: number; twenty: number };
  ends: { first: number; set: number; second: number; more: number; long: number };
  answered: number;
  allAnswered: number;
  visits: number;
  perVisit: number | null;
  minutesPerVisit: number | null;
  returned: number;
  learning: { met: number; right: number };
  byFeature: { feature: string; answered: number }[];
  groups: { shorts: boolean; students: number; answered: number; days: number; minutes: number }[];
  compared: { before?: Compared; now?: Compared };
  launchedAt: string | null;
  weekPassed: boolean;
  gameShown?: number;
  gamePlayed?: number;
  shares: number;
  linkOpens: number;
  linkSignups: number;
  premiumShown: number;
  premiumTapped: number;
}
interface Compared {
  students: number;
  answered: number;
  days: number;
  minutes: number;
}

const LABEL: Record<string, string> = { shorts: "Shorts", quick_five: "Quick Five", subject: "Subject practice", topics: "All topics", timed: "Timed practice", mock: "Mock exam", plan: "Study plan" };
/** Below this many, a percentage says more than the data does. */
const ENOUGH = 10;
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const day = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "Africa/Lagos" });
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

function Bars({ rows }: { rows: { label: string; value: number; note?: string; strong?: boolean }[] }) {
  const most = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="mt-3 space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[9rem_1fr_5.5rem] items-center gap-2 text-sm font-semibold">
          <span>{r.label}</span>
          <span aria-hidden className="h-3 rounded-full bg-muted">
            {r.value ? <span className={`block h-3 rounded-full ${r.strong === false ? "bg-primary/40" : "bg-primary"}`} style={{ width: `${Math.max(3, (r.value / most) * 100)}%` }} /> : null}
          </span>
          <span className="text-right tabular-nums">
            {r.value}
            {r.note ? <span className="ml-1 text-xs font-normal text-muted-foreground">{r.note}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Rows({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="mt-2 w-full text-sm">
      <thead className="border-b text-left text-muted-foreground">
        <tr>
          {head.map((h, i) => (
            <Th key={h} right={i > 0}>
              {h}
            </Th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map(([label, ...cells]) => (
          <tr key={label}>
            <th scope="row" className="px-3 py-2 text-left font-semibold">
              {label}
            </th>
            {cells.map((c, i) => (
              <td key={i} className="px-3 py-2 text-right tabular-nums">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** `when` is the picked range in words, such as "in the last 7 days". */
export function ShortsView({ d, when }: { d: ShortsNumbers; when: string }) {
  const f = d.funnel;
  const steps = [
    { label: "Used the app", value: f.used, strong: false },
    { label: "Opened Shorts", value: f.opened, of: f.used },
    { label: "Answered 1", value: f.one, of: f.opened },
    { label: "Answered 5", value: f.five, of: f.opened },
    { label: "Answered 10", value: f.ten, of: f.opened },
    { label: "Answered 20+", value: f.twenty, of: f.opened },
  ];
  const ends = d.ends;
  const { before, now } = d.compared;
  const compare = d.weekPassed && before && now;
  const tiles: [string, string | number, string][] = [
    ["Questions answered", d.answered, `${pct(d.answered, d.allAnswered)}% of all questions`],
    ["Typical visit", d.perVisit ?? "–", "questions"],
    ["Typical time", d.minutesPerVisit ?? "–", "minutes a visit"],
    ["Came back another day", d.returned, `${pct(d.returned, f.one)}% of those who answered`],
  ];

  return (
    <div className="space-y-5">
      <Headline
        title={f.used ? `${f.opened} of ${f.used} students who used the app opened Shorts.` : `Nobody used the app ${when}.`}
        text={f.opened ? `${f.five} of them answered at least 5 questions, and ${f.twenty} answered 20 or more.` : "There is nothing to read until someone opens it."}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, n, sub]) => (
          <div key={label} className="game-card p-4">
            <p className="text-sm font-semibold text-muted-foreground">{label}</p>
            <p className="font-display text-3xl font-semibold tabular-nums">{n}</p>
            <p className="text-xs text-muted-foreground">{sub}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <AdminCard title="How far do they get?" sub={`Students, ${when}. The percentage is of those who opened it.`}>
          <Bars rows={steps.map((s) => ({ label: s.label, value: s.value, strong: s.strong, note: s.of ? `${pct(s.value, s.of)}%` : undefined }))} />
        </AdminCard>
        <AdminCard title="Where do visits end?" sub={`${d.visits} ${d.visits === 1 ? "visit" : "visits"} with at least one answer.`}>
          <Bars
            rows={(
              [
                ["Inside 1st set (1–4)", ends.first],
                ["After 1st set (5)", ends.set],
                ["In 2nd set (6–10)", ends.second],
                ["Up to 20", ends.more],
                ["More than 20", ends.long],
              ] as const
            ).map(([label, value]) => ({ label, value, note: d.visits ? `${pct(value, d.visits)}%` : undefined }))}
          />
        </AdminCard>
        <AdminCard title="Are they learning?" sub={`Questions missed or skipped before, and met again in Shorts ${when}.`}>
          {d.learning.met ? (
            <>
              <p className="mt-3 font-display text-4xl font-semibold tabular-nums">
                {d.learning.met >= ENOUGH ? `${pct(d.learning.right, d.learning.met)}%` : `${d.learning.right} of ${d.learning.met}`}
              </p>
              <p className="text-sm">
                {d.learning.met >= ENOUGH ? `now right: ${d.learning.right} of ${d.learning.met}.` : "now right. Too few so far to read much into it."}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">Every one of these was wrong the time before, so the number rising over the weeks is the sign to watch.</p>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No missed question has come back yet. It takes a few sets.</p>
          )}
        </AdminCard>
        <AdminCard title="Do they practise more?" sub={d.launchedAt ? `Per student. Shorts was first used on ${day.format(new Date(d.launchedAt))}.` : "Nobody has used Shorts yet."}>
          {compare ? (
            <Rows
              head={["All students", "Week before Shorts", "Last 7 days"]}
              rows={[
                ["Questions", before.answered, now.answered],
                ["Days practised", before.days, now.days],
                ["Minutes practising", before.minutes, now.minutes],
                ["Students practising", before.students, now.students],
              ]}
            />
          ) : d.launchedAt ? (
            <p className="mt-2 text-sm text-muted-foreground">The before-and-after shows once Shorts has been out for a full week.</p>
          ) : null}
          {d.groups.length ? (
            <Rows
              head={[capital(when), "Students", "Questions", "Days", "Minutes"]}
              rows={d.groups.map((g) => [g.shorts ? "Use Shorts" : "Do not", g.students, g.answered, g.days, g.minutes])}
            />
          ) : null}
          <p className="mt-2 text-xs text-muted-foreground">Keen students may be the ones who try Shorts, so trust the before-and-after more than the two groups.</p>
        </AdminCard>
        <AdminCard title="Where questions are answered" sub={`Members, ${when}.`}>
          <Bars rows={d.byFeature.map((x) => ({ label: LABEL[x.feature] ?? x.feature, value: x.answered, strong: x.feature === "shorts" }))} />
        </AdminCard>
        <AdminCard title="Games, sharing and Premium" sub={`${capital(when)}.`}>
          <Rows
            head={["", "Count"]}
            rows={[
              ["Students offered a game", d.gameShown ?? 0],
              ["Students who played", d.gamePlayed ?? 0],
              ["Questions shared (new links)", d.shares],
              ["People who opened a link", d.linkOpens],
              ["Of those, signed up", d.linkSignups],
              ["Students shown the Premium card", d.premiumShown],
              ["Tapped Get Premium", d.premiumTapped],
            ]}
          />
        </AdminCard>
      </div>
    </div>
  );
}
