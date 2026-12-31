import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { StudentGroups } from "@/components/admin/student-groups";
import { pickWindow } from "@/lib/admin/pick-window";
import { studentsPage } from "@/lib/admin/students";
import type { WindowParams } from "@/lib/admin/window";

export default function AdminMessageStudentsPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <Groups searchParams={searchParams} />
    </AdminPage>
  );
}

/** The groups look at the whole exam year, so this page has no time range. */
async function Groups({ searchParams }: { searchParams: WindowParams }) {
  const w = await pickWindow(searchParams, "30d");
  const result = await studentsPage(w);
  const today = result ? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(result.at)) : "";
  return (
    <div className="space-y-5">
      <PageHead title="Students" question="Who would a message bring back?" at={result?.at ?? null} section="students" path="/admin/users/message" />
      {result ? <StudentGroups users={result.data.users} activity={result.data.activity} today={today} /> : <LoadFailed what="the students" />}
    </div>
  );
}
