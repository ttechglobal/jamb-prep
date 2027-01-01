import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { UsersView } from "@/components/admin/users-view";
import { pickWindow } from "@/lib/admin/pick-window";
import { studentsOnFreeDays, studentsPage } from "@/lib/admin/students";
import { inWindow, type WindowParams } from "@/lib/admin/window";

export default function AdminUsersPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <Everyone searchParams={searchParams} />
    </AdminPage>
  );
}

async function Everyone({ searchParams }: { searchParams: WindowParams }) {
  const w = await pickWindow(searchParams, "30d");
  const result = await studentsPage(w);
  const free = result ? await studentsOnFreeDays() : new Set<string>();
  return (
    <div className="space-y-5">
      <PageHead title="Students" question="Who are our students?" at={result?.at ?? null} section="students" path="/admin/users" window={w} />
      {result ? (
        <>
          <UsersView rows={result.data.users.map((u) => ({ ...u, free_days: free.has(u.id) }))} total={result.data.total} active={result.data.active} joined={result.data.joined} sources={result.data.sources} season={w.season} when={inWindow(w)} />
          {result.data.total > result.data.users.length ? (
            <p className="text-sm text-muted-foreground">
              The list holds the {result.data.users.length} most recently active of {result.data.total} members. Find a student searches everyone.
            </p>
          ) : null}
        </>
      ) : (
        <LoadFailed what="the students" />
      )}
    </div>
  );
}
