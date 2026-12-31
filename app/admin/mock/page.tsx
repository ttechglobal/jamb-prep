import Link from "next/link";
import { AdminCard, Headline } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { Th } from "@/components/admin/period-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { TakingNow } from "@/components/admin/taking-now";
import { buttonVariants } from "@/components/ui/button";
import { adminRpc } from "@/lib/admin/data";

interface Entry {
  name: string;
  course: string | null;
  score: number | null;
  left: number | null;
  new: boolean;
  account: boolean;
  cameBack: boolean;
}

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

/** Whether the monthly mock brings people in, and who sat it. */
export default function AdminMockPage() {
  return (
    <AdminPage>
      <Mocks />
    </AdminPage>
  );
}

async function Mocks() {
  const result = await adminRpc<{ mocks: Mock[] }>("admin_mock_numbers");
  const mocks = result?.data.mocks;
  // Null until its database change is applied; the rest of the page still shows.
  const signup = (await adminRpc<{ mocks: Record<string, Signup> }>("admin_mock_signup"))?.data.mocks;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl font-semibold">Monthly mock</h1>
          <p className="text-muted-foreground">New means first seen within 15 minutes before starting the mock.</p>
        </div>
        <Link href="/admin/mock/all" className={buttonVariants({ variant: "outline", size: "lg" })}>
          All mocks together
        </Link>
        <RefreshButton at={result?.at} />
      </header>

      <TakingNow />

      {!mocks ? <p className="game-card p-4">Couldn&apos;t read the numbers. Refresh to try again.</p> : null}
      {mocks && !mocks.length ? <p className="game-card p-4">No mock has opened yet.</p> : null}

      {mocks?.map((m) => (
        <section key={m.code} className="space-y-3" aria-label={m.title}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-semibold">{m.title}</h2>
            <Link href={`/admin/mock/${m.code}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              How they performed
            </Link>
          </div>
          <Headline
            title={`${m.newStarted} of ${m.started} were new to JAMB Prep`}
            text={`Of the new ones: ${m.newFinished} finished, ${m.newAccounts} now have an account, ${m.newCameBack} came back after the mock.`}
          />
          {signup?.[m.code] ? <SignupCard s={signup[m.code]} /> : null}
          <AdminCard title="Who sat it" sub={`${m.started} started, ${m.finished} finished. Top 200 by score.`}>
            <table className="mt-2 w-full text-left text-sm">
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Course</Th>
                  <Th>Score</Th>
                  <Th>Left page</Th>
                  <Th>Who</Th>
                  <Th>Account</Th>
                  <Th>Came back</Th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {m.entries.map((e, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2 font-semibold">{e.name}</td>
                    <td className="px-3 py-2">{e.course ?? ""}</td>
                    <td className="px-3 py-2 tabular-nums">{e.score ?? "not in"}</td>
                    <td className="px-3 py-2 tabular-nums">{e.left ?? ""}</td>
                    <td className="px-3 py-2">{e.new ? "New" : "Existing"}</td>
                    <td className="px-3 py-2">{e.account ? "Yes" : "No"}</td>
                    <td className="px-3 py-2">{e.cameBack ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminCard>
        </section>
      ))}
    </div>
  );
}

function SignupCard({ s }: { s: Signup }) {
  const steps = [
    ["Had the offer", s.shown],
    ["Saw it", s.seen],
    ["Tapped Create account", s.tapped],
    ["Submitted", s.tried],
    ["Made an account", s.done],
    ["Tapped Sign in", s.signIn],
  ] as const;
  return (
    <AdminCard title="Sign-up on the result" sub="Guests who reached their result, each counted once.">
      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {steps.map(([label, n]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      {s.reasons.length ? (
        <ul className="mt-3 text-sm">
          {s.reasons.map((r) => (
            <li key={r.reason}>
              Failed {r.times} {r.times === 1 ? "time" : "times"}: {r.reason}
            </li>
          ))}
        </ul>
      ) : null}
    </AdminCard>
  );
}
