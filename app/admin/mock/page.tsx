import { AdminCard, Headline } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { Th } from "@/components/admin/period-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { TakingNow } from "@/components/admin/taking-now";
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

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl font-semibold">Monthly mock</h1>
          <p className="text-muted-foreground">New means first seen within 15 minutes before starting the mock.</p>
        </div>
        <RefreshButton at={result?.at} />
      </header>

      <TakingNow />

      {!mocks ? <p className="game-card p-4">Couldn&apos;t read the numbers. Refresh to try again.</p> : null}
      {mocks && !mocks.length ? <p className="game-card p-4">No mock has opened yet.</p> : null}

      {mocks?.map((m) => (
        <section key={m.code} className="space-y-3" aria-label={m.title}>
          <h2 className="text-2xl font-semibold">{m.title}</h2>
          <Headline
            title={`${m.newStarted} of ${m.started} were new to JAMB Prep`}
            text={`Of the new ones: ${m.newFinished} finished, ${m.newAccounts} now have an account, ${m.newCameBack} came back after the mock.`}
          />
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
