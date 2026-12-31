import Link from "next/link";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { NewcomerList, PractisedList } from "@/components/admin/today-lists";
import { RevenueCard } from "@/components/admin/revenue-card";
import { share, StatCard } from "@/components/admin/stat";
import { buttonVariants } from "@/components/ui/button";
import { adminRpc } from "@/lib/admin/data";
import type { Home, TodayPage } from "@/lib/admin/home";
import { pickWindow } from "@/lib/admin/pick-window";
import { naira } from "@/lib/admin/premium";
import { adminWaiting, remindersStopped, type Waiting } from "@/lib/admin/waiting";
import { beforeWindow, inWindow, windowArgs, type WindowParams } from "@/lib/admin/window";
import { nextMock } from "@/lib/quiz/monthly";
import { cn } from "@/lib/utils";

export default function AdminTodayPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <Today searchParams={searchParams} />
    </AdminPage>
  );
}

const students = (n: number) => `${n} ${n === 1 ? "student" : "students"}`;

async function Today({ searchParams }: { searchParams: WindowParams }) {
  // Always opens on today, whatever range was picked on another page.
  const w = await pickWindow(searchParams, "today", { keepRange: false });
  const [result, waiting] = await Promise.all([adminRpc<TodayPage>("admin_today_page", windowArgs(w)), adminWaiting()]);
  const head = <PageHead title="Today" question="Who is here, and what needs me?" at={result?.at ?? null} path="/admin" window={w} keepRange={false} />;
  if (!result) {
    return (
      <div className="space-y-5">
        {head}
        <LoadFailed what="the numbers" />
      </div>
    );
  }
  const o = result.data;
  const when = inWindow(w);
  const before = beforeWindow(w);

  return (
    <div className="space-y-5">
      {head}
      <section aria-label={`Numbers ${when}`} className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Used the app" value={o.used} note={`of ${students(o.members)}. ${o.on_app} on the phone app`} before={o.used_before} beforeLabel={before} running={w.range === "today"} />
        <StatCard label="Practised" value={o.active} note={`answered a question${o.guests ? `. ${o.guests} guests did too` : ""}`} before={o.active_before} beforeLabel={before} running={w.range === "today"} />
        <StatCard label="New members" value={o.joined} note={`joined ${when}`} before={o.joined_before} beforeLabel={before} running={w.range === "today"} />
        <StatCard label="Came back" value={o.active ? `${share(o.returning, o.active)}%` : "–"} note={`${o.returning} of the ${o.active} who practised have done it on 2 days or more`} />
        <RevenueCard value={naira(o.revenue_kobo)} note={`${o.payers} ${o.payers === 1 ? "member" : "members"} paid ${when}`} />
      </section>

      {w.current && waiting ? <WaitingFor w={waiting.data} at={waiting.at} /> : null}

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <AdminCard title={`Who practised (${o.active})`} sub="Latest first. Tap a name to see everything about them.">
          <PractisedList rows={o.practised} today={w.range === "today"} empty={`No member has practised ${when}${w.range === "today" ? " yet" : ""}.`} />
        </AdminCard>
        <AdminCard title={`Who joined (${o.joined})`} sub="Newest first, with where they came from.">
          <NewcomerList rows={o.newcomers} today={w.range === "today"} empty={`Nobody has joined ${when}${w.range === "today" ? " yet" : ""}.`} />
        </AdminCard>
      </div>

      <People days={o.people} unit={o.unit} running={w.current} />
      {w.current ? <ComingUp /> : null}
    </div>
  );
}

const waitedSince = (at: string, now: number) => {
  const days = Math.floor((now - Date.parse(at)) / 86_400_000);
  return days < 1 ? "asked today" : days === 1 ? "waiting since yesterday" : `the oldest has waited ${days} days`;
};

/** Every job only the owner can do. The menu shows the same counts. */
function WaitingFor({ w, at }: { w: Waiting; at: string }) {
  const now = Date.parse(at);
  const since = (job: { oldest?: string | null }) => (job.oldest ? waitedSince(job.oldest, now) : "");
  const jobs = [
    { n: w.resets.n, title: "Locked out, asking for a new password", text: since(w.resets), href: "/admin/password-resets", label: "Help" },
    { n: w.payouts.n, title: w.payouts.n === 1 ? "Ambassador payout" : "Ambassador payouts", text: `${naira(w.payouts.kobo)}, ${since(w.payouts)}`, href: "/admin/money", label: "Pay" },
    { n: w.rewards.n, title: "Airtime or data to send", text: `₦${w.rewards.naira.toLocaleString("en-NG")}, ${since(w.rewards)}`, href: "/admin/money", label: "Pay" },
    { n: w.reports.n, title: w.reports.n === 1 ? "Reported question" : "Reported questions", text: since(w.reports), href: "/admin/study", label: "Check" },
    { n: w.schools.n, title: w.schools.n === 1 ? "School with computers to approve" : "Schools with computers to approve", text: "They have only the free questions until you approve them", href: "/admin/schools", label: "Open" },
    { n: remindersStopped(w, at) ? 1 : 0, title: "The 2pm and 6pm reminders have stopped", text: `${students(w.reminders.members)} turned them on, and none has gone out in the last day`, href: "/admin/notifications/automatic", label: "Open" },
  ].filter((j) => j.n > 0);

  return (
    <AdminCard title="Waiting for you" sub={jobs.length ? undefined : "Nothing is waiting. Well done."}>
      {jobs.length ? (
        <ul className="mt-1 divide-y">
          {jobs.map((j) => (
            <li key={j.title} className="flex items-center gap-3 py-2.5">
              <span className="grid h-10 min-w-10 place-items-center rounded-xl bg-gold-soft px-2 font-display text-lg font-semibold text-gold-ink tabular-nums">{j.n}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-tight">{j.title}</p>
                <p className="text-sm text-muted-foreground">{j.text}</p>
              </div>
              <Link href={j.href} className={cn(buttonVariants({ size: "lg", variant: "outline" }))}>
                {j.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {w.keys.n ? (
        <p className="mt-2 border-t-2 pt-3 text-sm text-muted-foreground">
          When you have time: {w.keys.n} answer {w.keys.n === 1 ? "key looks" : "keys look"} doubtful.{" "}
          <Link href="/admin/study#keys" className="font-semibold text-primary hover:underline">
            Look through them
          </Link>
        </p>
      ) : null}
    </AdminCard>
  );
}

const date = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("en-NG", { weekday: "short", timeZone: "UTC" });

function People({ days, unit, running }: { days: Home["people"]; unit: Home["unit"]; running: boolean }) {
  const peak = Math.max(1, ...days.map((d) => d.people));
  const weekly = unit === "week";
  const crowded = days.length > 20;
  const last = running ? days.length - 1 : -1;
  return (
    <AdminCard title={`Members practising each ${unit}`} sub={weekly ? `Each bar is a week, starting on its Monday.${running ? " The last is still running." : ""}` : running ? "Today is still running." : undefined}>
      <ol className="mt-3 flex h-48 items-end gap-1">
        {days.map((d, n) => (
          <li key={d.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${weekly ? "Week of " : ""}${date.format(new Date(d.day))}: ${students(d.people)}`}>
            <span className={cn("text-xs font-semibold tabular-nums", crowded && "hidden sm:block")}>{d.people}</span>
            <span aria-hidden className={cn("w-full rounded-t-md", n === last ? "bg-primary/35" : "bg-primary")} style={{ height: `${Math.max(2, (d.people / peak) * 66)}%` }} />
            <span className={cn("whitespace-nowrap text-center text-[0.7rem] leading-tight text-muted-foreground", crowded && n % 5 !== 0 && "invisible")}>
              <span aria-hidden>
                {crowded || weekly ? null : <span className="hidden sm:block">{weekday.format(new Date(d.day))}</span>}
                {new Date(d.day).getUTCDate()}
              </span>
              <span className="sr-only">{date.format(new Date(d.day))}</span>
            </span>
          </li>
        ))}
      </ol>
    </AdminCard>
  );
}

const lagosDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" });
const longDay = new Intl.DateTimeFormat("en-NG", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

function ComingUp() {
  const mock = nextMock();
  if (!mock) return null;
  const days = Math.round((Date.parse(mock.opens) - Date.parse(lagosDay.format(new Date()))) / 86_400_000);
  return (
    <AdminCard title="Coming up">
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p>
          <b>{mock.title}</b> opens {longDay.format(new Date(mock.opens))}, {days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/notifications" className={cn(buttonVariants({ size: "lg", variant: "outline" }))}>
            Tell students
          </Link>
          <Link href="/admin/community" className={cn(buttonVariants({ size: "lg", variant: "outline" }))}>
            This week&apos;s community message
          </Link>
        </div>
      </div>
    </AdminCard>
  );
}
