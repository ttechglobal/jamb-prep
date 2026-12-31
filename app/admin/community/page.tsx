import Link from "next/link";
import { AdminPage } from "@/components/admin/gate";
import { CopyForWhatsApp } from "@/components/admin/leaderboard";
import { PageHead } from "@/components/admin/page-head";
import { QuizLinks } from "@/components/admin/quiz-links";
import plan from "@/lib/community/plan-2026-27.json";
import { weekMessage } from "@/lib/community/week-message";
import { mockInWeek } from "@/lib/quiz/monthly";
import { weekCode } from "@/lib/quiz/week";
import { cn } from "@/lib/utils";

/**
 * The 300+ community for the 2027 UTME: the active quiz's link, then each week's quiz and study messages, ready to
 * copy, with the whole season below as a record. The plan is a fixed file for this one season, not edited here.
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

const TAB = "grid size-11 place-items-center rounded-xl border-2 font-semibold aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground";

async function Plan({ searchParams }: { searchParams: Params }) {
  const asked = (await searchParams).week;
  const now = currentWeek();
  // Week 0 is the warm-up before the season: a quiz, with no study messages.
  const warmUp = asked === "0";
  const week = plan.weeks.find((w) => w.week === Number(asked)) ?? plan.weeks[now - 1];
  const messages = week.messages as Record<string, string>;
  const shown = warmUp ? 0 : week.week;
  const everyone = weekMessage(plan.streams, messages);

  return (
    <div>
      <PageHead title="Messages" question={`What does the 300+ community (${plan.season}) get this week?`} section="messages" path="/admin/community" />

      <QuizLinks />

      <h2 className="mt-8 text-2xl font-semibold">Week by week</h2>
      <nav aria-label="Week" className="mt-3 flex flex-wrap gap-1.5">
        {[0, ...plan.weeks.map((w) => w.week)].map((n) => (
          <Link key={n} href={`/admin/community?week=${n}`} aria-current={n === shown ? "page" : undefined} className={cn(TAB, n === now && "border-primary")}>
            {n}
          </Link>
        ))}
      </nav>

      {warmUp ? (
        <>
          <h3 className="mt-5 text-xl font-semibold">Week 0: warm-up</h3>
          <p className="text-muted-foreground">Concord, before the season starts. It counts for nothing.</p>
          <QuizLinks key="WEEK00" code="WEEK00" />
        </>
      ) : (
        <>
          <h3 className="mt-5 text-xl font-semibold">
            Week {week.week}: {week.dates}
            {week.week === now ? <span className="ml-2 text-base text-primary">current</span> : null}
          </h3>
          {mockInWeek(week.from) ? <p className="mt-2 font-semibold text-primary">Mock weekend ({mockInWeek(week.from)!.title}): no community quiz. Leave the quiz out of this week&apos;s message.</p> : null}
          {week.subjects && !mockInWeek(week.from) ? <QuizLinks key={week.week} code={weekCode(week.week)} /> : null}
          <section className="game-card mt-5 max-w-xl p-4" aria-labelledby="all-t">
            <h3 id="all-t" className="text-lg font-semibold">
              This week&apos;s message for everyone
            </h3>
            <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-muted p-3 font-sans text-sm">{everyone}</pre>
            <CopyForWhatsApp text={everyone} disabled={false} />
          </section>

          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">One group at a time</summary>
          <div className="mt-2 grid gap-4 lg:grid-cols-2">
            {plan.streams.map((stream) => (
              <section key={stream} className="game-card flex flex-col p-4">
                <h4 className="text-lg font-semibold">{stream}</h4>
                <pre className="mt-2 flex-1 whitespace-pre-wrap rounded-xl bg-muted p-3 font-sans text-sm">{messages[stream]}</pre>
                <CopyForWhatsApp text={messages[stream]} disabled={false} />
              </section>
            ))}
          </div>
          </details>
        </>
      )}

      <details className="game-card mt-8 p-4">
      <summary className="cursor-pointer text-lg font-semibold">The whole season</summary>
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
      </details>
    </div>
  );
}
