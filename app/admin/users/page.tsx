import { AdminPage } from "@/components/admin/gate";
import { PeriodNav, periodFrom } from "@/components/admin/period-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { StudentGroups, type Activity } from "@/components/admin/student-groups";
import { TopStudents, type Board } from "@/components/admin/top-students";
import { UsersView, type UserRow } from "@/components/admin/users-view";
import { adminRpc } from "@/lib/admin/data";

interface Users {
  total: number;
  users: UserRow[];
  boards: Board[];
  /** Missing until the database change is applied. */
  activity?: Activity[];
}

type Params = Promise<{ days?: string }>;

export default function AdminUsersPage({ searchParams }: { searchParams: Params }) {
  return (
    <AdminPage>
      <UsersData searchParams={searchParams} />
    </AdminPage>
  );
}

async function UsersData({ searchParams }: { searchParams: Params }) {
  const days = periodFrom((await searchParams).days);
  // One call for the groups, the list and the leaderboards. Grouping and searching happen in the browser.
  const result = await adminRpc<Users>("admin_users_page", { p_days: days });
  if (!result) return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the students. Press Refresh to try again.</p>
        <RefreshButton />
      </div>
    );
  const o = result.data;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(result.at));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Students</h1>
          <p className="text-muted-foreground">Who should I message today?</p>
        </div>
        <p className="game-card ml-auto px-4 py-2 text-sm font-semibold text-muted-foreground">
          <span className="mr-2 font-display text-2xl font-semibold text-foreground">{o.total}</span>
          total students
        </p>
        <RefreshButton at={result.at} />
      </div>

      {o.activity ? (
        <StudentGroups users={o.users} activity={o.activity} today={today} />
      ) : (
        <p role="status" className="game-card p-4 text-sm">The groups appear once the latest database change is applied.</p>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-3">
        <h2 className="text-2xl font-semibold">Everyone ({o.total})</h2>
        <PeriodNav href="/admin/users" days={days} />
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-3">
          <UsersView rows={o.users} days={days} />
          {o.total > o.users.length ? (
            <p className="text-sm text-muted-foreground">
              Showing the {o.users.length} most recently active of {o.total} members.
            </p>
          ) : null}
        </div>
        <aside className="xl:sticky xl:top-4">
          <TopStudents boards={o.boards} />
        </aside>
      </div>
    </div>
  );
}
