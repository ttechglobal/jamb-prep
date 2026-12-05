import { AdminPage } from "@/components/admin/gate";
import { PeriodNav, periodFrom, Stat } from "@/components/admin/period-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { TopStudents, type Board } from "@/components/admin/top-students";
import { UsersView, type UserRow } from "@/components/admin/users-view";
import { adminRpc } from "@/lib/admin/data";

interface Users {
  days: number;
  total: number;
  joined_in_period: number;
  active_in_period: number;
  premium: number;
  users: UserRow[];
  boards: Board[];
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
  // One call for the list and the leaderboards. Searching, sorting and the Premium filter happen in the browser.
  const result = await adminRpc<Users>("admin_users_page", { p_days: days });
  if (!result) return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the users. Press Refresh to try again.</p>
        <RefreshButton />
      </div>
    );
  const o = result.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold">Users</h1>
        <RefreshButton at={result.at} />
        <PeriodNav href="/admin/users" days={days} />
      </div>
      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Members" value={o.total} note="signed up and set up" />
        <Stat label="Premium" value={o.premium} note="paid and still active" />
        <Stat label="New" value={o.joined_in_period} note={`last ${days} days`} />
        <Stat label="Practised" value={o.active_in_period} note={`last ${days} days`} />
      </section>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-3">
          <UsersView rows={o.users} days={days} />
          {o.total > o.users.length ? (
            <p className="text-sm text-muted-foreground">
              Showing the {o.users.length} most recently active of {o.total} members.
            </p>
          ) : null}
        </div>
        <aside className="order-first xl:sticky xl:top-4 xl:order-none">
          <TopStudents boards={o.boards} />
        </aside>
      </div>
    </div>
  );
}
