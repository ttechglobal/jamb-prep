import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { AdminPage } from "@/components/admin/gate";
import { RefreshButton } from "@/components/admin/refresh-button";
import { RevenueCard } from "@/components/admin/revenue-card";
import { DailyChart, type DayPoint } from "@/components/admin/daily-chart";
import { ComeBack, Features, InstallSteps, Scores, StandsOut, type Insights } from "@/components/admin/insights";
import { LikelyToPay, type Likely } from "@/components/admin/likely-to-pay";
import { PeriodNav, periodFrom, Th } from "@/components/admin/period-nav";
import { adminRpc } from "@/lib/admin/data";
import { naira } from "@/lib/admin/premium";
import { cn } from "@/lib/utils";

interface Overview {
  days: number;
  funnel: { step: string; visitors: number }[];
  daily: DayPoint[];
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
  insights?: Insights;
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export default function AdminOverviewPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  return (
    <AdminPage>
      <OverviewData searchParams={searchParams} />
    </AdminPage>
  );
}

async function OverviewData({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  // A week by default, so what happened before the latest changes does not hide what is happening now.
  const days = periodFrom((await searchParams).days ?? "7");
  // The whole page is one call.
  const result = await adminRpc<Home>("admin_home", { p_days: days });
  if (!result) return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the numbers. Press Refresh to try again.</p>
        <RefreshButton />
      </div>
    );
  const o = result.data;
  const insights = o.insights;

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
        {insights ? (
          <Card label="Answered a question" value={insights.active} now={insights.active} before={insights.active_before} days={days} />
        ) : (
          <Card label="Active this week" value={o.users.active_7d} note={`${o.users.active_today} today`} />
        )}
        <Card label="Came back" value={o.users.practised_on_2plus_days} note={`practised on 2+ of the last ${days} days`} />
        <Card label="Premium" value={o.users.premium_active} note={`${o.users.payers} ever paid · ${pct(o.users.payers, o.users.members)}% of members`} />
        <RevenueCard value={naira(o.users.revenue_kobo)} />
      </section>

      {insights ? (
        <>
          <StandsOut data={insights} days={days} />
          <Features rows={insights.features} days={days} />
          <ComeBack cohorts={insights.cohorts} reminders={insights.reminders} today={o.daily[o.daily.length - 1].day} />
        </>
      ) : (
        <p role="status" className="game-card p-4 text-sm">The new insights appear once the latest database change is applied.</p>
      )}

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
        {insights ? <Scores scores={insights.scores} days={days} /> : null}
        {insights?.install ? <InstallSteps data={insights.install} /> : null}
      </div>

      <LikelyToPay rows={o.likely} taps={o.subscribe.people} countingTaps={o.subscribe.counting_since !== null} days={days} />
    </div>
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
