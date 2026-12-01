import { AdminPage } from "@/components/admin/gate";
import { PeriodNav, periodFrom, Stat } from "@/components/admin/period-nav";
import { RefreshButton } from "@/components/admin/refresh-button";
import { UsersView, type UserRow } from "@/components/admin/users-view";
import { adminDb } from "@/lib/admin/auth";

interface Users {
  days: number;
  total: number;
  joined_in_period: number;
  active_in_period: number;
  premium: number;
  users: UserRow[];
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
  // One call. Searching, sorting and the Premium filter happen in the browser.
  const { data, error } = await adminDb().rpc("admin_users_list", { p_days: days });
  if (error || !data) return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the users. Press Refresh to try again.</p>
        <RefreshButton />
      </div>
    );
  const o = data as Users;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold">Users</h1>
        <RefreshButton />
        <PeriodNav href="/admin/users" days={days} />
      </div>
      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Members" value={o.total} note="signed up and set up" />
        <Stat label="Premium" value={o.premium} note="paid and still active" />
        <Stat label="New" value={o.joined_in_period} note={`last ${days} days`} />
        <Stat label="Practised" value={o.active_in_period} note={`last ${days} days`} />
      </section>
      <UsersView rows={o.users} days={days} />
      {o.total > o.users.length ? (
        <p className="text-sm text-muted-foreground">
          Showing the {o.users.length} most recently active of {o.total} members.
        </p>
      ) : null}
    </div>
  );
}
