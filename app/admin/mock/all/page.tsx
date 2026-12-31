import Link from "next/link";
import { AdminPage } from "@/components/admin/gate";
import { MockAcross } from "@/components/admin/mock-across";
import { RefreshButton } from "@/components/admin/refresh-button";
import { mockPaper, openedMockCodes } from "@/lib/admin/mock-papers";

/** How students have done over every mock so far. */
export default function AdminMockAcrossPage() {
  return (
    <AdminPage>
      <Data />
    </AdminPage>
  );
}

async function Data() {
  const codes = await openedMockCodes();
  const read = codes ? await Promise.all(codes.data.map((c) => mockPaper(c.code))) : [];
  // One paper that could not be read would skew the averages, so none are shown.
  if (!codes || read.some((r) => !r)) {
    return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the mocks. Press Refresh to try again.</p>
        <RefreshButton />
      </div>
    );
  }
  const papers = read.flatMap((r) => (r && r.data.quiz_attempts.length ? [r.data] : []));
  return (
    <div className="space-y-4">
      <Link href="/admin/mock" className="text-sm font-semibold text-primary hover:underline">
        Monthly mock
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-semibold">All mocks: performance</h1>
        <RefreshButton at={codes.at} />
      </header>
      {papers.length ? <MockAcross papers={papers} /> : <p className="game-card p-4">No mock has been sat yet.</p>}
    </div>
  );
}
