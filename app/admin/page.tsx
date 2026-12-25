import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Link from "next/link";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { RefreshButton } from "@/components/admin/refresh-button";
import { RevenueCard } from "@/components/admin/revenue-card";
import { buttonVariants } from "@/components/ui/button";
import { adminRpc } from "@/lib/admin/data";
import { naira } from "@/lib/admin/premium";
import type { Home } from "@/lib/admin/home";
import { inWindow, readWindow, windowArgs, type WindowParams } from "@/lib/admin/window";
import { WindowNav } from "@/components/admin/window-nav";
import { cn } from "@/lib/utils";

type Params = WindowParams;

export default function AdminOverviewPage({ searchParams }: { searchParams: Params }) {
  return (
    <AdminPage>
      <OverviewData searchParams={searchParams} />
    </AdminPage>
  );
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const students = (n: number) => `${n} ${n === 1 ? "student" : "students"}`;

async function OverviewData({ searchParams }: { searchParams: Params }) {
  const w = readWindow(await searchParams, "7d");
  const result = await adminRpc<Home>("admin_home_window", windowArgs(w));
  const header = (
    <div className="flex flex-wrap items-center gap-3">
      <div>
        <h1 className="text-3xl font-semibold">Overview</h1>
        <p className="text-muted-foreground">Are we OK, and what should I do today?</p>
      </div>
      <RefreshButton at={result?.at} />
      <WindowNav path="/admin" window={w} />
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
  const o = result.data;
  const when = inWindow(w);

  return (
    <div className="space-y-5">
      {header}
      <section aria-label={`Numbers ${when}`} className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <Card label="Members" value={o.members} note={`signed up, in ${w.season}`} />
        <Card label="New members" value={o.joined} note={`joined ${when}`} before={o.joined_before} />
        <Card label="Practised" value={o.active} note={`members who answered a question ${when}`} before={o.active_before} />
        <Card label="Came back" value={o.active ? `${pct(o.returning, o.active)}%` : "–"} note={`${o.returning} of ${o.active} have practised on 2 days or more`} />
        <RevenueCard value={naira(o.revenue_kobo)} note={`${o.payers} ${o.payers === 1 ? "member" : "members"} paid ${when}`} />
      </section>

      {w.current ? <DoToday today={o.today} now={new Date(result.at).getTime()} /> : null}
      <People days={o.people} unit={o.unit} />
    </div>
  );
}

function Card({ label, value, note, before }: { label: string; value: number | string; note: string; before?: number | null }) {
  const diff = typeof value === "number" && typeof before === "number" ? value - before : null;
  const Arrow = diff === null || diff === 0 ? Minus : diff > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="game-card p-3">
      <p className="text-sm font-semibold leading-tight text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-3xl font-semibold leading-none">{value}</p>
      <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{note}</p>
      {diff !== null ? (
        <p className={cn("mt-1 flex items-center gap-1 text-xs font-semibold", diff > 0 ? "text-success" : diff < 0 ? "text-destructive" : "text-muted-foreground")}>
          <Arrow className="size-3.5" aria-hidden />
          {before} in the period before
        </p>
      ) : null}
    </div>
  );
}

/** Only what is true today is listed, most urgent first. */
function DoToday({ today, now }: { today: Home["today"]; now: number }) {
  const sent = today.reminder_last_sent ? new Date(today.reminder_last_sent).getTime() : 0;
  const things = [
    today.reminder_members > 0 && now - sent > 36 * 3_600_000
      ? {
          title: "The 2pm and 6pm reminders are not going out",
          text: `${students(today.reminder_members)} turned them on, and no 2pm or 6pm send has gone out in the last day. Messages you send by hand still work. The automatic sender has to be set up: npm run reminders:setup, with the site address.`,
          href: "/admin/notifications",
          label: "Notifications",
        }
      : null,
    today.quiet_once > 0
      ? {
          title: `${students(today.quiet_once)} tried once and ${today.quiet_once === 1 ? "has" : "have"} not come back`,
          text: "Send them a WhatsApp message while they still remember the app.",
          href: "/admin/users",
          label: "Message them",
        }
      : null,
    today.reports > 0
      ? {
          title: `${today.reports} reported ${today.reports === 1 ? "question is" : "questions are"} waiting`,
          text: "A wrong answer key loses a student's trust.",
          href: "/admin/study#reports",
          label: "Check them",
        }
      : null,
  ].filter((t) => t !== null);

  return (
    <AdminCard title="Do today">
      {things.length ? (
        <ol className="divide-y">
          {things.map((t, n) => (
            <li key={t.title} className="flex flex-wrap items-center gap-3 py-3">
              <span className="grid size-9 place-items-center rounded-xl bg-gold-soft font-display font-semibold text-gold-ink">{n + 1}</span>
              <div className="min-w-0 flex-1 basis-64">
                <p className="font-semibold">{t.title}</p>
                <p className="text-sm text-muted-foreground">{t.text}</p>
              </div>
              <Link href={t.href} className={buttonVariants({ size: "lg" })}>
                {t.label}
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">Nothing urgent today.</p>
      )}
    </AdminCard>
  );
}

const date = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "UTC" });

function People({ days, unit }: { days: Home["people"]; unit: Home["unit"] }) {
  const peak = Math.max(1, ...days.map((d) => d.people));
  const weekly = unit === "week";
  return (
    <AdminCard title={`Members practising each ${unit}`} sub={weekly ? "Each bar is a week, starting on its Monday. The last is still running." : "Today is still running."}>
      <ol className="mt-3 flex h-48 items-end gap-1">
        {days.map((d, n) => (
          <li key={d.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${weekly ? "Week of " : ""}${date.format(new Date(d.day))}: ${students(d.people)}`}>
            <span className={cn("text-xs font-semibold", days.length > 20 && "hidden sm:block")}>{d.people}</span>
            <span
              aria-hidden
              className={cn("w-full rounded-t-md", n === days.length - 1 ? "bg-primary/35" : "bg-primary")}
              style={{ height: `${Math.max(2, (d.people / peak) * 70)}%` }}
            />
            <span className={cn("whitespace-nowrap text-[0.7rem] text-muted-foreground", days.length > 20 && n % 5 !== 0 && "invisible")}>
              <span aria-hidden>{new Date(d.day).getUTCDate()}</span>
              <span className="sr-only">{date.format(new Date(d.day))}</span>
            </span>
          </li>
        ))}
      </ol>
    </AdminCard>
  );
}
