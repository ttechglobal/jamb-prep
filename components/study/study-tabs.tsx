import Link from "next/link";
import { cn } from "@/lib/utils";

const VIEWS = [
  { id: "read", label: "Study", href: "/read" },
  { id: "games", label: "Games", href: "/games" },
  { id: "plan", label: "Study plan", href: "/plan" },
];

/** The switch across the top of the Study tab: the ways to learn that are not a practice round. */
export function StudyTabs({ active, className }: { active?: "read" | "games" | "plan"; className?: string }) {
  return (
    <nav aria-label="Study" className={cn("mb-4 grid max-w-xl auto-cols-fr grid-flow-col rounded-xl bg-muted p-0.5", className)}>
      {VIEWS.map((v) => (
        <Link
          key={v.id}
          href={v.href}
          aria-current={v.id === active ? "page" : undefined}
          className={cn(
            "rounded-[0.6rem] py-2.5 text-center font-display text-sm font-semibold",
            "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            v.id === active ? "bg-card shadow-[0_2px_0_0_var(--border)]" : "text-muted-foreground",
          )}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}
