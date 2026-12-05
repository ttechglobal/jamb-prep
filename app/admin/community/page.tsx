import Link from "next/link";
import { AdminPage } from "@/components/admin/gate";
import { CopyForWhatsApp } from "@/components/admin/leaderboard";
import plan from "@/lib/community/plan-2026-27.json";
import { cn } from "@/lib/utils";

/**
 * The 300+ community's study plan for the 2027 UTME: this week's message for each stream, ready to copy, and the
 * whole season below as a record. The plan is a fixed file for this one season, not something edited here.
 */
type Params = Promise<{ week?: string }>;

export default function AdminCommunityPage({ searchParams }: { searchParams: Params }) {
  return (
    <AdminPage>
      <Plan searchParams={searchParams} />
    </AdminPage>
  );
}

/** The week running today in Lagos. Before the season it is week 1, and after it the last week. */
function currentWeek() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  return plan.weeks.filter((w) => w.from <= today).length || 1;
}

async function Plan({ searchParams }: { searchParams: Params }) {
  const asked = Number((await searchParams).week);
  const now = currentWeek();
  const week = plan.weeks.find((w) => w.week === asked) ?? plan.weeks[now - 1];
  const messages = week.messages as Record<string, string>;

  return (
    <div>
      <h1 className="text-3xl font-semibold">Community plan {plan.season}</h1>
      <p className="mt-1 text-muted-foreground">Two topics Monday to Friday. Quiz and English at the weekend.</p>

      <nav aria-label="Week" className="mt-4 flex flex-wrap gap-1.5">
        {plan.weeks.map((w) => (
          <Link
            key={w.week}
            href={`/admin/community?week=${w.week}`}
            aria-current={w.week === week.week ? "page" : undefined}
            className={cn(
              "grid size-11 place-items-center rounded-xl border-2 font-semibold aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground",
              w.week === now && "border-primary",
            )}
          >
            {w.week}
          </Link>
        ))}
      </nav>

      <h2 className="mt-6 text-2xl font-semibold">
        Week {week.week}: {week.dates}
        {week.week === now ? <span className="ml-2 text-base text-primary">current</span> : null}
      </h2>

      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        {plan.streams.map((stream) => (
          <section key={stream} className="game-card flex flex-col p-4">
            <h3 className="text-lg font-semibold">{stream}</h3>
            <pre className="mt-2 flex-1 whitespace-pre-wrap rounded-xl bg-muted p-3 font-sans text-sm">{messages[stream]}</pre>
            <CopyForWhatsApp text={messages[stream]} disabled={false} />
          </section>
        ))}
      </div>

      <h2 className="mt-8 text-2xl font-semibold">The whole season</h2>
      <ol className="mt-3 divide-y-2">
        {plan.weeks.map((w) => (
          <li key={w.week} className="py-3">
            <Link href={`/admin/community?week=${w.week}`} className="font-semibold hover:underline">
              Week {w.week} · {w.dates}
            </Link>
            <span className="ml-2 text-sm text-muted-foreground">{w.week < now ? "past" : w.week === now ? "this week" : "coming"}</span>
            <p className="text-sm">
              {w.subjects ? Object.entries(w.subjects).map(([id, s]) => `${id === "crk" ? "CRK" : id[0].toUpperCase() + id.slice(1)}: ${s?.label}`).join(" · ") : w.note}
            </p>
            {w.english ? <p className="text-sm text-muted-foreground">Weekend English: {w.english}</p> : null}
            {w.mock ? <p className="text-sm font-medium text-primary">{w.mock}</p> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
