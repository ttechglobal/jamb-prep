import { AdminPage } from "@/components/admin/gate";
import { PageHead } from "@/components/admin/page-head";
import { ReadingCard, type Reading } from "@/components/admin/reading-card";
import { adminRpc } from "@/lib/admin/data";

export default function AdminReadingPage() {
  return (
    <AdminPage>
      <Data />
    </AdminPage>
  );
}

async function Data() {
  const result = await adminRpc<Reading>("admin_reading");
  return (
    <div className="space-y-5">
      <PageHead title="Usage" question="Which lessons are read, and where do students stop? All time." at={result?.at ?? null} section="usage" path="/admin/usage/reading" />
      <ReadingCard reading={result?.data ?? null} />
    </div>
  );
}
