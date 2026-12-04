import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Link from "next/link";
import { AdminPage } from "@/components/admin/gate";
import { RefreshButton } from "@/components/admin/refresh-button";
import { DailyChart, type DayPoint } from "@/components/admin/daily-chart";
import { adminDb } from "@/lib/admin/auth";
import { naira } from "@/lib/admin/premium";
import { MODE_LABEL } from "@/lib/engine/presets";
import { cn } from "@/lib/utils";

interface Mode {
  mode: keyof typeof MODE_LABEL | "path";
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
interface Features {
  modes: Mode[];
  read: {
    opened_read: number;
    opened_lesson: number;
    lessons_opened: number;
    finished_students: number;
    lessons_finished: number;
    counting_since: string | null;
  };
}
interface Prev {
  joined: number;
  rounds: number;
  finished: number;
  active_members: number;
}

const PERIODS = [7, 14, 30, 90];
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export default function AdminOverviewPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  return (
    <AdminPage>
      <OverviewData searchParams={searchParams} />
    </AdminPage>
  );
}

async function OverviewData({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const asked = Number((await searchParams).days);
  const days = PERIODS.includes(asked) ? asked : 14;
  const db = adminDb();
  const [current, previous, extra] = await Promise.all([
    db.rpc("admin_overview", { p_days: days }),
    db.rpc("admin_overview_prev", { p_days: days }),
    db.rpc("admin_features", { p_days: days }),
  ]);
  if (current.error || !current.data) return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the numbers. Press Refresh to try again.</p>
        <RefreshButton />
      </div>
    );
  const o = current.data as Overview;
  const prev = (previous.data ?? null) as Prev | null;
  // Until the database has this function, the older list (with the path inside Subject Practice) still shows.
  const features = (extra.data ?? null) as Features | null;
  const modes = features?.modes ?? o.modes;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold">Overview</h1>
        <RefreshButton />
        <nav aria-label="Period" className="ml-auto flex rounded-xl bg-muted p-1">
          {PERIODS.map((p) => (
            <Link
              key={p}
              href={`/admin?days=${p}`}
              aria-current={p === days ? "page" : undefined}
              className="inline-flex h-9 items-center rounded-lg px-3 text-sm font-semibold text-muted-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-sm"
            >
              {p}d
            </Link>
          ))}
        </nav>
      </div>

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Card label="Members" value={o.users.members} note="signed up and set up" />
        <Card label="New members" value={o.users.joined} now={o.users.joined} before={prev?.joined} days={days} />
        <Card label="Premium" value={o.users.premium_active} note={`${o.users.payers} ever paid · ${pct(o.users.payers, o.users.members)}% of members`} />
        <Card label="Revenue" value={naira(o.users.revenue_kobo)} note="all time" />
        <Card label="Active this week" value={o.users.active_7d} note={`${o.users.active_today} today`} />
        <Card label="Came back" value={o.users.practised_on_2plus_days} note="practised on 2+ days" />
      </section>

      <section className="game-card p-4" aria-labelledby="daily-t">
        <h2 id="daily-t" className="text-lg font-semibold">Practice each day</h2>
        <div className="mt-2">
          <DailyChart data={o.daily} />
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Funnel title="Sign-up funnel" sub="Visitors at each step, from the landing page to a finished setup" steps={o.funnel} />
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
                    <span className="font-semibold">{m.mode === "path" ? "Study path" : (MODE_LABEL[m.mode] ?? m.mode)}</span>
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
      </div>

      {features ? <ReadUsage read={features.read} days={days} /> : null}
    </div>
  );
}

function ReadUsage({ read, days }: { read: Features["read"]; days: number }) {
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

function Funnel({ title, sub, steps }: { title: string; sub: string; steps: { step: string; visitors: number }[] }) {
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
    </section>
  );
}
