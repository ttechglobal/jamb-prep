import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { TopStudents } from "@/components/admin/top-students";
import { pickWindow } from "@/lib/admin/pick-window";
import { studentsPage } from "@/lib/admin/students";
import type { WindowParams } from "@/lib/admin/window";

export default function AdminTopStudentsPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <Top searchParams={searchParams} />
    </AdminPage>
  );
}

async function Top({ searchParams }: { searchParams: WindowParams }) {
  const result = await studentsPage(await pickWindow(searchParams, "30d"));
  return (
    <div className="space-y-5">
      <PageHead title="Students" question="Who earned the most XP? Ready to share." at={result?.at ?? null} section="students" path="/admin/users/top" />
      {result ? (
        <div className="max-w-xl">
          <TopStudents boards={result.data.boards} />
        </div>
      ) : (
        <LoadFailed what="the boards" />
      )}
    </div>
  );
}
