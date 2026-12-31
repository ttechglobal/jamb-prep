import Link from "next/link";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { MockEntries, type Entry } from "@/components/admin/mock-entries";
import { MockTabs } from "@/components/admin/mock-tabs";
import { subjectName } from "@/components/admin/mock-report";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { Bars, Funnel, share, StatCard } from "@/components/admin/stat";
import { TakingNow } from "@/components/admin/taking-now";
import { buttonVariants } from "@/components/ui/button";
import { adminRpc } from "@/lib/admin/data";
import { analyseMock, percent, SMALL_GROUP, solidTopic } from "@/lib/admin/mock-analysis";
import { mockPaper } from "@/lib/admin/mock-papers";
import { MONTHLY_MOCKS, mockState } from "@/lib/quiz/monthly";
import { cn } from "@/lib/utils";

interface Mock {
  code: string;
  title: string;
  started: number;
  finished: number;
  newStarted: number;
  newFinished: number;
  newAccounts: number;
  newCameBack: number;
  entries: Entry[];
}

/** How far guests got from their result to an account. */
interface Signup {
  shown: number;
  seen: number;
  tapped: number;
  tried: number;
  done: number;
  signIn: number;
  reasons: { reason: string; times: number }[];
}

type Params = Promise<{ mock?: string; month?: string }>;

/** Whether each monthly mock brings people in, and who sat it. */
export default function AdminMockPage({ searchParams }: { searchParams: Params }) {
  return (
    <AdminPage>
      <OneMock searchParams={searchParams} />
    </AdminPage>
  );
}

/** The mock asked for, else the first of the month asked for, else the latest one that has opened. */
function pick({ mock, month }: { mock?: string; month?: string }) {
  const now = Date.now();
  const opened = MONTHLY_MOCKS.filter((m) => mockState(m, now) !== "soon");
  return MONTHLY_MOCKS.find((m) => m.code === mock) ?? MONTHLY_MOCKS.find((m) => month && m.opens.startsWith(month)) ?? opened.at(-1) ?? MONTHLY_MOCKS[0];
}

const day = new Intl.DateTimeFormat("en-NG", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

async function OneMock({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const chosen = pick(params);
  const state = mockState(chosen);
  const result = await adminRpc<{ mocks: Mock[] }>("admin_mock_numbers");
  const head = (
    <>
      <PageHead title="Mock" question="Did it bring students in, and did they stay?" at={result?.at ?? null} path="/admin/mock" />
      <MockTabs chosen={chosen.code} />
      <div>
        <h2 className="text-2xl font-semibold">{chosen.title}</h2>
        <p className="text-sm text-muted-foreground">
          {day.format(new Date(chosen.opens))} to {day.format(new Date(chosen.closes))}.{" "}
          {state === "soon" ? "Not open yet." : state === "open" ? "Open now." : state === "late" ? "Closed for ranking, but late students can still sit it." : "Closed."}
        </p>
      </div>
    </>
  );
  if (!result) {
    return (
      <div className="space-y-5">
        {head}
        <LoadFailed what="the mock" />
      </div>
    );
  }
  const m = result.data.mocks.find((x) => x.code === chosen.code);
  if (state === "soon" || !m) {
    return (
      <div className="space-y-5">
        {head}
        <AdminCard title={state === "soon" ? "Numbers show here once it opens" : "No numbers for this mock yet"} sub={chosen.oneFree ? "Each student gets one free mock. After that it takes Premium, or 2 friends invited." : "Free for everyone."}>
          <Link href="/admin/notifications" className={cn(buttonVariants({ variant: "outline", size: "lg", className: "mt-3" }))}>
            Tell students about it
          </Link>
        </AdminCard>
      </div>
    );
  }

  const [signups, paper] = await Promise.all([adminRpc<{ mocks: Record<string, Signup> }>("admin_mock_signup"), m.started ? mockPaper(m.code) : null]);
  const signup = signups?.data.mocks[m.code];
  const report = paper ? analyseMock(paper.data.quiz_questions, paper.data.quiz_attempts, paper.data.seconds_per_question) : null;
  const weak = report ? report.topics.filter((t) => solidTopic(t) && t.students >= SMALL_GROUP).slice(0, 5) : [];

  return (
    <div className="space-y-5">
      {head}
      {state === "open" || state === "late" ? <TakingNow /> : null}

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Started" value={m.started} note={`${m.finished} finished`} />
        <StatCard label="New to JAMB Prep" value={m.newStarted} note={`${share(m.newStarted, m.started)}% of those who started`} />
        <StatCard label="Made an account" value={m.newAccounts} note={`${share(m.newAccounts, m.newStarted)}% of the new ones`} />
        <StatCard label="Came back after" value={m.newCameBack} note={`${share(m.newCameBack, m.newStarted)}% of the new ones`} />
        <StatCard label="Middle score" value={report?.counted ? report.medianScore : "–"} note={report?.counted ? `out of 400, among ${report.counted} who answered half or more` : "nobody has finished yet"} />
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <AdminCard title="From guest to account" sub="Guests on their result page, each counted once. The biggest drop is marked.">
          {signup?.shown ? (
            <>
              <Funnel
                steps={[
                  { label: "Reached their result", value: signup.shown },
                  { label: "Saw the offer", value: signup.seen },
                  { label: "Tapped Create account", value: signup.tapped },
                  { label: "Submitted", value: signup.tried },
                  { label: "Made an account", value: signup.done },
                ]}
              />
              <p className="mt-3 text-sm text-muted-foreground">
                {signup.signIn} tapped Sign in.
                {signup.reasons.map((r) => ` Failed ${r.times} ${r.times === 1 ? "time" : "times"}: ${r.reason === "user_already_exists" ? "that email already has an account" : r.reason.replace(/\.+$/, "")}.`)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No guest has reached a result yet.</p>
          )}
        </AdminCard>

        <AdminCard title="What they got wrong" sub="The weakest topics, by share of answers that were right.">
          {weak.length ? (
            <Bars of={100} unit="%" rows={weak.map((t) => ({ label: t.topic, value: percent(t.right, t.chances), note: subjectName(t.subjectId) }))} />
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Not enough answers to say yet.</p>
          )}
          <Link href={`/admin/mock/${m.code}`} className={cn(buttonVariants({ variant: "outline", size: "lg", className: "mt-4" }))}>
            Full report, subject by subject
          </Link>
        </AdminCard>
      </div>

      <MockEntries key={m.code} entries={m.entries} started={m.started} />
    </div>
  );
}
