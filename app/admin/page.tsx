import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { AdminPage } from "@/components/admin/gate";
import { RefreshButton } from "@/components/admin/refresh-button";
import { DailyChart, type DayPoint } from "@/components/admin/daily-chart";
import { LikelyToPay, type Likely } from "@/components/admin/likely-to-pay";
import { PeriodNav, periodFrom, Th } from "@/components/admin/period-nav";
import { adminRpc } from "@/lib/admin/data";
import { naira } from "@/lib/admin/premium";
import { MODE_LABEL } from "@/lib/engine/presets";
import { cn } from "@/lib/utils";

interface Mode {
  mode: keyof typeof MODE_LABEL | "path" | "plan";
  started: number;
  completed: number;
  students: number;
}

interface Overview {
  days: number;
  funnel: { step: string; visitors: number }[];
  daily: DayPoint[];
  modes: Mode[];
  users: {
    members: number;
    joined: number;
    active_today: number;
    active_7d: number;
    practised_on_2plus_days: number;
    premium_active: number;
    payers: number;
    revenue_kobo: number;
  };
}
interface Newcomers {
  referred: boolean;
  joined: number;
  answered: number;
  practised: number;
  returned: number;
}
interface Home extends Overview {
  joined_before: number;
  newcomers: Newcomers[];
  likely: Likely[];
  /** Everyone with a plan this season. Missing until the database change is applied. */
  study_plan?: { built: number; practised: number; starred: number; week_done: number; tapped: number; paid: number };
  subscribe: { people: number; counting_since: string | null };
  /** Missing until the database change is applied. */
  sections?: { section: string; people: number }[];
  sections_since?: string | null;
  read: {
    opened_read: number;
    opened_lesson: number;
    lessons_opened: number;
    finished_students: number;
    lessons_finished: number;
    counting_since: string | null;
  };
}

const KIND_LABEL: Record<string, string> = { ...MODE_LABEL, plan: "Study plan", path: "All topics" };
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export default function AdminOverviewPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  return (
    <AdminPage>
      <OverviewData searchParams={searchParams} />
    </AdminPage>
  );
}

async function OverviewData({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const days = periodFrom((await searchParams).days);
  // The whole page is one call.
  const result = await adminRpc<Home>("admin_home", { p_days: days });
  if (!result) return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the numbers. Press Refresh to try again.</p>
        <RefreshButton />
      </div>
    );
  const o = result.data;
  const modes = o.modes;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold">Overview</h1>
        <RefreshButton at={result.at} />
        <PeriodNav href="/admin" days={days} />
      </div>

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Card label="Members" value={o.users.members} note="signed up and set up" />
        <Card label="New members" value={o.users.joined} now={o.users.joined} before={o.joined_before} days={days} />
        <Card label="Premium" value={o.users.premium_active} note={`${o.users.payers} ever paid · ${pct(o.users.payers, o.users.members)}% of members`} />
        <Card label="Revenue" value={naira(o.users.revenue_kobo)} note="all time" />
        <Card label="Active this week" value={o.users.active_7d} note={`${o.users.active_today} today`} />
        <Card label="Came back" value={o.users.practised_on_2plus_days} note="practised on 2+ days" />
      </section>

      <NewStudents rows={o.newcomers} days={days} />

      <section className="game-card p-4" aria-labelledby="daily-t">
        <h2 id="daily-t" className="text-lg font-semibold">Practice each day</h2>
        <div className="mt-2">
          <DailyChart data={o.daily} />
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Funnel title="Sign-up funnel" sub={`Visitors at each step in the last ${days} days, from the landing page to a finished setup`} steps={o.funnel} />
        {o.study_plan ? <PlanSteps plan={o.study_plan} /> : null}
      </div>

      <section className="game-card p-4" aria-labelledby="modes-t">
        <h2 id="modes-t" className="text-lg font-semibold">What people practise</h2>
        <p className="text-sm text-muted-foreground">
          <span className="mr-1 inline-block size-2.5 rounded-sm bg-brand-bright/35 align-middle" /> started
          <span className="mx-1 ml-3 inline-block size-2.5 rounded-sm bg-primary align-middle" /> finished
        </p>
        {modes.length ? (
          <ul className="mt-3 space-y-3">
            {modes.map((m) => (
              <li key={m.mode}>
                <div className="flex items-baseline gap-2 text-sm">
                  <span className="font-semibold">{KIND_LABEL[m.mode] ?? m.mode}</span>
                  <span className="ml-auto text-muted-foreground">
                    {m.completed} of {m.started} finished ({pct(m.completed, m.started)}%) · {m.students} {m.students === 1 ? "student" : "students"}
                  </span>
                </div>
                <div className="mt-1 h-3 rounded-full bg-muted">
                  <div className="relative h-3 rounded-full bg-brand-bright/35" style={{ width: `${pct(m.started, Math.max(...modes.map((x) => x.started)))}%` }}>
                    <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${pct(m.completed, m.started)}%` }} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted-foreground">No rounds in this period yet.</p>
        )}
      </section>

      {o.sections ? <Sections rows={o.sections} since={o.sections_since ?? null} days={days} /> : null}

      <LikelyToPay rows={o.likely} taps={o.subscribe.people} countingTaps={o.subscribe.counting_since !== null} days={days} />

      <ReadUsage read={o.read} days={days} />
    </div>
  );
}

const SECTION_LABEL: Record<string, string> = {
  practice: "Practice",
  plan: "Study plan",
  topics: "All topics",
  read: "Read",
  novel: "JAMB novel",
  games: "Games list",
  ranks: "Ranks",
  progress: "My progress",
  study: "Study timer",
};

/** Which parts of the app students open. A game that was played shows by name. */
function Sections({ rows, since, days }: { rows: NonNullable<Home["sections"]>; since: string | null; days: number }) {
  const most = Math.max(1, ...rows.map((r) => r.people));
  const from = since ? new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "Africa/Lagos" }).format(new Date(since)) : null;
  return (
    <section className="game-card p-4" aria-labelledby="sections-t">
      <h2 id="sections-t" className="text-lg font-semibold">Where students go</h2>
      <p className="text-sm text-muted-foreground">
        People who opened each part in the last {days} days. {from ? `Counted since ${from}.` : "Counted from now on."}
      </p>
      <ul className="mt-3 space-y-2">
        {rows.map((r) => (
          <li key={r.section}>
            <div className="flex items-baseline gap-2 text-sm">
              <span className="font-medium">{SECTION_LABEL[r.section] ?? r.section.replace(/^game:/, "Game: ").replace(/-/g, " ")}</span>
              <span className="ml-auto font-display text-lg font-semibold leading-none">{r.people}</span>
            </div>
            <div className="mt-1 h-3 rounded-full bg-muted">
              <div className="h-3 rounded-full bg-primary" style={{ width: `${Math.max(2, (r.people / most) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Where students on a study plan stop, and whether the plan leads to paying. */
function PlanSteps({ plan }: { plan: NonNullable<Home["study_plan"]> }) {
  return (
    <Funnel
      title="Study plan"
      sub="Everyone with a plan this season, whatever period is picked above"
      steps={[
        { step: "Built a plan", visitors: plan.built },
        { step: "Practised a plan topic", visitors: plan.practised },
        { step: "Won a star", visitors: plan.starred },
        { step: "Passed their first week's practice", visitors: plan.week_done },
      ]}
      footer={`Of those with a plan, ${plan.tapped} tapped Subscribe and ${plan.paid} ${plan.paid === 1 ? "has" : "have"} paid.`}
    />
  );
}

/** What members who joined in the period have done since, with those an ambassador brought in kept apart. */
function NewStudents({ rows, days }: { rows: Newcomers[]; days: number }) {
  const none = { joined: 0, answered: 0, practised: 0, returned: 0 };
  const referred = rows.find((r) => r.referred) ?? none;
  const direct = rows.find((r) => !r.referred) ?? none;
  const all = {
    joined: referred.joined + direct.joined,
    answered: referred.answered + direct.answered,
    practised: referred.practised + direct.practised,
    returned: referred.returned + direct.returned,
  };
  const cell = (n: number, of: number) => (
    <td className="px-3 py-2 text-right">
      <span className="font-display text-lg font-semibold">{n}</span>
      <span className="block text-xs text-muted-foreground">{pct(n, of)}%</span>
    </td>
  );

  return (
    <section className="game-card overflow-x-auto p-4" aria-labelledby="new-t">
      <h2 id="new-t" className="text-lg font-semibold">
        New students
      </h2>
      <p className="text-sm text-muted-foreground">Members who joined in the last {days} days, and how far they have got. Those who joined today have not had a second day yet.</p>
      {all.joined ? (
        <table className="mt-2 w-full min-w-[32rem] text-sm">
          <thead className="border-b text-left text-muted-foreground">
            <tr>
              <Th>Came from</Th>
              <Th right>Joined</Th>
              <Th right>Answered a question</Th>
              <Th right>Answered 5 or more</Th>
              <Th right>Practised on 2+ days</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(
              [
                ["An ambassador", referred],
                ["On their own", direct],
                ["All", all],
              ] as const
            ).map(([label, r]) => (
              <tr key={label} className={label === "All" ? "bg-muted/40" : undefined}>
                <th scope="row" className="px-3 py-2 text-left font-semibold">
                  {label}
                </th>
                <td className="px-3 py-2 text-right font-display text-lg font-semibold">{r.joined}</td>
                {cell(r.answered, r.joined)}
                {cell(r.practised, r.joined)}
                {cell(r.returned, r.joined)}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Nobody joined in this period.</p>
      )}
    </section>
  );
}

function ReadUsage({ read, days }: { read: Home["read"]; days: number }) {
  const since = read.counting_since
    ? new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "Africa/Lagos" }).format(new Date(read.counting_since))
    : null;
  return (
    <section aria-labelledby="read-t">
      <h2 id="read-t" className="text-lg font-semibold">
        Read
      </h2>
      <p className="text-sm text-muted-foreground">
        Last {days} days. {since ? `Opening has been counted since ${since}.` : "Opening is counted from now on. Nothing has arrived yet."}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card label="Opened Read" value={read.opened_read} note="people who saw the Read page" />
        <Card label="Opened a lesson" value={read.opened_lesson} note={`${read.lessons_opened} lesson opens`} />
        <Card label="Finished a lesson" value={read.finished_students} note="members who reached the end" />
        <Card label="Lessons finished" value={read.lessons_finished} note="counted once per student" />
      </div>
    </section>
  );
}

function Card({
  label,
  value,
  now,
  before,
  days,
  unit,
  note,
}: {
  label: string;
  value: number | string;
  now?: number;
  before?: number;
  days?: number;
  unit?: string;
  note?: string;
}) {
  const diff = now !== undefined && before !== undefined ? now - before : null;
  return (
    <div className="game-card p-3">
      <p className="text-sm font-semibold leading-tight text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-3xl font-semibold leading-none">{value}</p>
      {diff !== null ? (
        <p className={cn("mt-1.5 flex items-center gap-1 text-xs font-medium", diff > 0 ? "text-success" : diff < 0 ? "text-destructive" : "text-muted-foreground")}>
          {diff > 0 ? <ArrowUpRight className="size-3.5" aria-hidden /> : diff < 0 ? <ArrowDownRight className="size-3.5" aria-hidden /> : <Minus className="size-3.5" aria-hidden />}
          {diff === 0 ? "Same as" : `${diff > 0 ? "+" : ""}${diff}${unit ? ` ${unit}` : ""} vs`} previous {days}d
        </p>
      ) : note ? (
        <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{note}</p>
      ) : null}
    </div>
  );
}

function Funnel({ title, sub, steps, footer }: { title: string; sub: string; steps: { step: string; visitors: number }[]; footer?: string }) {
  const first = Math.max(1, steps[0]?.visitors ?? 0, ...steps.map((s) => s.visitors));
  return (
    <section className="game-card p-4" aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">{sub}</p>
      <ol className="mt-3 space-y-3">
        {steps.map((s, i) => {
          const before = i > 0 ? steps[i - 1].visitors : null;
          return (
            <li key={s.step}>
              <div className="flex items-baseline gap-2 text-sm">
                <span className="font-medium">{s.step}</span>
                <span className="ml-auto font-display text-lg font-semibold leading-none">{s.visitors}</span>
              </div>
              <div className="mt-1 h-3 rounded-full bg-muted">
                <div className="h-3 rounded-full bg-primary" style={{ width: `${Math.max(s.visitors ? 2 : 0, (s.visitors / first) * 100)}%` }} />
              </div>
              {before !== null && before > 0 ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {pct(s.visitors, before)}% of the step above continue{s.visitors < before ? ` (${before - s.visitors} dropped off)` : ""}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
      {footer ? <p className="mt-3 border-t-2 pt-3 text-sm font-semibold">{footer}</p> : null}
    </section>
  );
}
