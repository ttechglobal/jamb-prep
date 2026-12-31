import type { Metadata } from "next";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { logout } from "@/app/admin/actions";
import { AdminSidebar } from "@/components/admin/sidebar";
import { isAdmin } from "@/lib/admin/auth";
import { adminWaiting, menuCounts } from "@/lib/admin/waiting";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const signOut = (
    <form action={logout}>
      <button type="submit" className="flex h-11 w-full items-center gap-3 rounded-xl px-3 font-display font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
        <LogOut className="size-5" aria-hidden />
        Sign out
      </button>
    </form>
  );

  return (
    <div className="min-h-dvh lg:flex">
      {/* The sidebar reads the pathname, which is not known at build time on pages like /admin/users/[id]. */}
      <Suspense fallback={<aside className="hidden w-64 shrink-0 border-r-2 lg:block" aria-hidden />}>
        <Sidebar signOut={signOut} />
      </Suspense>
      <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}

/** The menu shows at once; its counts arrive when they are read, and only for someone signed in. */
function Sidebar({ signOut }: { signOut: React.ReactNode }) {
  return <AdminSidebar signOut={signOut} counts={counts()} />;
}

async function counts() {
  if (!(await isAdmin())) return null;
  const waiting = await adminWaiting();
  return waiting ? menuCounts(waiting.data, waiting.at) : null;
}
