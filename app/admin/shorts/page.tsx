import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { ShortsView, type ShortsNumbers } from "@/components/admin/shorts-view";
import { adminRpc } from "@/lib/admin/data";
import { pickWindow } from "@/lib/admin/pick-window";
import { inWindow, windowArgs, type WindowParams } from "@/lib/admin/window";

export default function AdminShortsPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <Data searchParams={searchParams} />
    </AdminPage>
  );
}

async function Data({ searchParams }: { searchParams: WindowParams }) {
  const w = await pickWindow(searchParams, "7d");
  const result = await adminRpc<ShortsNumbers>("admin_shorts", windowArgs(w));
  // Until the database has the new shape of these numbers, the old answer would break the page.
  const data = result?.data.funnel ? result.data : null;
  return (
    <div className="space-y-5">
      <PageHead title="Shorts" question="Do students tap it, how far do they get, and does it help?" at={result?.at ?? null} path="/admin/shorts" window={w} />
      {data ? <ShortsView d={data} when={inWindow(w)} /> : <LoadFailed what="the numbers" />}
    </div>
  );
}
