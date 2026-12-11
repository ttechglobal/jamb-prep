import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Practice and Games share one place on the phone's bottom bar. This switch sits at the top of both pages.
 * Larger screens have Games in their own navigation, so it is hidden there.
 */
export function PracticeTabs({ active }: { active: "practice" | "games" }) {
  const tabs = [
    { id: "practice", href: "/practice", label: "Practice" },
    { id: "games", href: "/games", label: "Games" },
  ] as const;
  return (
    <nav aria-label="Practice and games" className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1 sm:hidden">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={active === t.id ? "page" : undefined}
          className={cn(
            "grid h-11 place-items-center rounded-xl font-display text-base font-semibold transition-colors",
            active === t.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
