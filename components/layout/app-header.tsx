"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isFocusedPage, isMockPage } from "@/lib/games/session-route";
import { Logo } from "@/components/brand/logo";
import { StreakPill, XpPill } from "@/components/game/game-ui";
import { useAppState } from "@/lib/app-state";
import { liveStreak } from "@/lib/game/rules";
import { isTabActive } from "@/components/layout/bottom-nav";
import { HOME_HREF } from "@/lib/path/flag";
import { cn } from "@/lib/utils";

/** Desktop navigation. Phones use the bottom bar instead. */
const NAV = [
  { href: "/practice", label: "Practice" },
  { href: "/read", label: "Study" },
  { href: "/progress", label: "Progress" },
  { href: "/leaderboard", label: "Leaderboard" },
];

export function AppHeader() {
  const pathname = usePathname();
  const { profile, progress } = useAppState();
  const initial = (profile?.displayName || "?").charAt(0).toUpperCase();
  if (isFocusedPage(pathname)) return null;

  return (
    <header className={cn("sticky top-0 z-30 border-b-2 bg-background/95 backdrop-blur", isMockPage(pathname) && "max-sm:hidden")}>
      <div className="mx-auto flex h-15 max-w-5xl items-center gap-5 px-4">
        <Logo href={HOME_HREF} compact className="lg:hidden" />
        <nav aria-label="Main" className="hidden items-center gap-1 sm:flex lg:hidden">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isTabActive(item.href, pathname) ? "page" : undefined}
              className={cn(
                "rounded-xl px-3 py-2 font-display font-semibold text-muted-foreground transition-colors hover:text-foreground",
                "aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <StreakPill days={liveStreak(progress)} />
          <XpPill xp={progress.xp} />
          <Link
            href="/settings"
            aria-label="Your profile"
            className="ml-1 hidden size-10 sm:grid place-items-center rounded-full border-2 border-b-4 border-primary bg-secondary font-display font-semibold text-secondary-foreground transition hover:brightness-95"
          >
            {initial}
          </Link>
        </div>
      </div>
    </header>
  );
}
