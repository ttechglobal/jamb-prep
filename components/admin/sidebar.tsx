"use client";

import { ChartColumn, LayoutDashboard, LibraryBig, Menu, MessageSquare, Settings, TrendingUp, Trophy, Users, Wallet, X, Zap } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use, useEffect, useState } from "react";
import { FindStudent } from "@/components/admin/find-student";
import { LogoMark } from "@/components/brand/logo";
import { TABS, type WaitingKey } from "@/lib/admin/sections";

/** Jobs waiting under each item. Null when nobody is signed in, or the numbers could not be read. */
export type MenuCounts = Promise<Record<WaitingKey, number> | null>;

const paths = (tabs: { href: string }[]) => tabs.map((t) => t.href);

const ITEMS: { href: string; label: string; icon: typeof Users; owns: string[]; count?: WaitingKey }[] = [
  { href: "/admin", label: "Today", icon: LayoutDashboard, owns: [], count: "today" },
  { href: "/admin/users", label: "Students", icon: Users, owns: paths(TABS.students), count: "students" },
  { href: "/admin/growth", label: "Growth", icon: TrendingUp, owns: paths(TABS.growth) },
  { href: "/admin/mock", label: "Mock", icon: Trophy, owns: ["/admin/mock"] },
  { href: "/admin/usage", label: "Usage", icon: ChartColumn, owns: paths(TABS.usage) },
  { href: "/admin/shorts", label: "Shorts", icon: Zap, owns: ["/admin/shorts"] },
  { href: "/admin/study", label: "Questions", icon: LibraryBig, owns: paths(TABS.questions), count: "questions" },
  { href: "/admin/money", label: "Money", icon: Wallet, owns: paths(TABS.money), count: "money" },
  { href: "/admin/notifications", label: "Messages", icon: MessageSquare, owns: paths(TABS.messages) },
];

/** An item is current on every page under it. Today owns only /admin. */
const isActive = (pathname: string, item: { href: string; owns: string[] }) => pathname === item.href || item.owns.some((p) => pathname === p || pathname.startsWith(`${p}/`));

function AdminBrand() {
  return (
    <span className="inline-flex items-center gap-2 font-display text-lg font-semibold">
      <LogoMark />
      JAMB Prep admin
    </span>
  );
}

const LINK =
  "flex h-11 items-center gap-3 rounded-xl px-3 font-display font-semibold text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary";

function Badge({ counts, of }: { counts: MenuCounts; of: WaitingKey }) {
  const n = use(counts)?.[of] ?? 0;
  if (!n) return null;
  return (
    <span className="ml-auto min-w-6 rounded-full bg-gold-soft px-1.5 py-0.5 text-center text-xs text-gold-ink tabular-nums">
      {n}
      <span className="sr-only"> waiting</span>
    </span>
  );
}

function NavLinks({ pathname, counts, onNavigate }: { pathname: string; counts: MenuCounts; onNavigate?: () => void }) {
  return (
    <nav aria-label="Admin">
      <ul className="space-y-0.5">
        {ITEMS.map(({ href, label, icon: Icon, owns, count }) => (
          <li key={href}>
            <Link href={href} onClick={onNavigate} aria-current={isActive(pathname, { href, owns }) ? "page" : undefined} className={LINK}>
              <Icon className="size-5 shrink-0" aria-hidden />
              {label}
              {count ? (
                <Suspense fallback={null}>
                  <Badge counts={counts} of={count} />
                </Suspense>
              ) : null}
            </Link>
          </li>
        ))}
        <li className="mt-3 border-t-2 pt-3">
          <Link href="/admin/settings" onClick={onNavigate} aria-current={pathname === "/admin/settings" ? "page" : undefined} className={LINK}>
            <Settings className="size-5 shrink-0" aria-hidden />
            Settings
          </Link>
        </li>
      </ul>
    </nav>
  );
}

/** A fixed sidebar from large screens up, and a top bar with a slide-in menu below that. */
export function AdminSidebar({ signOut, counts }: { signOut: React.ReactNode; counts: MenuCounts }) {
  const pathname = usePathname();
  // The menu is open only on the page it was opened from, so moving to another page closes it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const setOpen = (value: boolean) => setOpenAt(value ? pathname : null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b-2 bg-background px-3 lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="admin-menu"
          className="inline-flex size-11 items-center justify-center rounded-xl text-foreground hover:bg-muted"
        >
          <Menu className="size-6" aria-hidden />
        </button>
        <AdminBrand />
        <span className="ml-auto">
          <FindStudent compact />
        </span>
      </header>

      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r-2 bg-background lg:flex">
        <div className="px-6 pb-3 pt-5"><AdminBrand /></div>
        <div className="px-3 pb-3"><FindStudent /></div>
        <div className="flex-1 overflow-y-auto px-3 pb-3">
          <NavLinks pathname={pathname} counts={counts} />
        </div>
        <div className="border-t-2 p-3">{signOut}</div>
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-foreground/40" />
          <div id="admin-menu" role="dialog" aria-modal="true" aria-label="Admin menu" className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-background shadow-xl">
            <div className="flex h-14 items-center justify-between border-b-2 pl-5 pr-2">
              <AdminBrand />
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="inline-flex size-11 items-center justify-center rounded-xl hover:bg-muted">
                <X className="size-6" aria-hidden />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <NavLinks pathname={pathname} counts={counts} onNavigate={() => setOpen(false)} />
            </div>
            <div className="border-t-2 p-3">{signOut}</div>
          </div>
        </div>
      ) : null}
    </>
  );
}
