import Link from "next/link";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { MockAcross } from "@/components/admin/mock-across";
import { MockTabs } from "@/components/admin/mock-tabs";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { Th } from "@/components/admin/period-nav";
import { share } from "@/components/admin/stat";
import { adminRpc } from "@/lib/admin/data";
import { mockPaper, openedMockCodes } from "@/lib/admin/mock-papers";

interface Row {
  code: string;
  title: string;
  started: number;
  finished: number;
  newStarted: number;
  newAccounts: number;
  newCameBack: number;
}

/** How students have done over every mock so far. */
export default function AdminMockAcrossPage() {
  return (
    <AdminPage>
      <Data />
    </AdminPage>
  );
}

async function Data() {
  const [codes, numbers] = await Promise.all([openedMockCodes(), adminRpc<{ mocks: Row[] }>("admin_mock_numbers")]);
  const read = codes ? await Promise.all(codes.data.map((c) => mockPaper(c.code))) : [];
  const papers = read.flatMap((r) => (r && r.data.quiz_attempts.length ? [r.data] : []));
  return (
    <div className="space-y-5">
      <PageHead title="Mock" question="Is each mock doing better than the last?" at={codes?.at ?? null} path="/admin/mock/all" />
      <MockTabs chosen="all" />
      {numbers ? (
        <AdminCard title="Mock by mock" sub="Percentages are of the students who were new to JAMB Prep.">
          <table className="mt-2 w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b text-muted-foreground">
              <tr>
                <Th>Mock</Th>
                <Th right>Started</Th>
                <Th right>Finished</Th>
                <Th right>New</Th>
                <Th right>Made an account</Th>
                <Th right>Came back</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {numbers.data.mocks.map((m) => (
                <tr key={m.code}>
                  <th scope="row" className="px-3 py-2.5">
                    <Link href={`/admin/mock?mock=${m.code}`} className="font-semibold text-primary hover:underline">
                      {m.title}
                    </Link>
                  </th>
                  <td className="px-3 py-2.5 text-right font-display text-lg font-semibold tabular-nums">{m.started}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{m.finished}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{m.newStarted}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {m.newAccounts} ({share(m.newAccounts, m.newStarted)}%)
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {m.newCameBack} ({share(m.newCameBack, m.newStarted)}%)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </AdminCard>
      ) : null}
      {/* One paper that could not be read would skew the averages, so none are shown. */}
      {!codes || read.some((r) => !r) ? <LoadFailed what="the papers" /> : papers.length ? <MockAcross papers={papers} /> : <p className="game-card p-4">No mock has been sat yet.</p>}
    </div>
  );
}
