import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPage } from "@/components/admin/gate";
import { MockReport } from "@/components/admin/mock-report";
import { RefreshButton } from "@/components/admin/refresh-button";
import { mockPaper } from "@/lib/admin/mock-papers";

/** How students did on one mock. */
export default function AdminMockReportPage({ params }: PageProps<"/admin/mock/[code]">) {
  return (
    <AdminPage>
      <Report params={params} />
    </AdminPage>
  );
}

async function Report({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Z0-9]{3,20}$/.test(code)) notFound();
  const result = await mockPaper(code);
  if (!result) {
    return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load this mock. Press Refresh to try again.</p>
        <RefreshButton />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <Link href={`/admin/mock?mock=${code}`} className="text-sm font-semibold text-primary hover:underline">
        Back to {result.data.title}
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-semibold">{result.data.title}: performance</h1>
        <RefreshButton at={result.at} />
      </header>
      <MockReport paper={result.data} />
    </div>
  );
}
