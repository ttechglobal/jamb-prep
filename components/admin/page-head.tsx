import Link from "next/link";
import { RefreshButton } from "@/components/admin/refresh-button";
import { WindowNav } from "@/components/admin/window-nav";
import { TABS, type Section, type Tab } from "@/lib/admin/sections";
import { adminWaiting } from "@/lib/admin/waiting";
import type { Window } from "@/lib/admin/window";

/** The top of every admin page: its name, the question it answers, its tabs, and the dates it covers. */
export function PageHead({
  title,
  question,
  at,
  section,
  path,
  window: w,
  keepRange,
}: {
  title: string;
  question: string;
  /** When the numbers were read. Leave out on a page with none, and no Refresh shows. */
  at?: string | null;
  section?: Section;
  path: string;
  window?: Window;
  keepRange?: boolean;
}) {
  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-3xl font-semibold">{title}</h1>
          <p className="text-muted-foreground">{question}</p>
        </div>
        {at !== undefined ? <RefreshButton at={at ?? undefined} /> : null}
      </div>
      {section ? <SectionTabs section={section} current={path} /> : null}
      {w ? <WindowNav path={path} window={w} keepRange={keepRange} /> : null}
    </header>
  );
}

async function SectionTabs({ section, current }: { section: Section; current: string }) {
  const tabs: Tab[] = TABS[section];
  const waiting = tabs.some((t) => t.count) ? (await adminWaiting())?.data : null;
  const counts = { resets: waiting?.resets.n ?? 0, reports: waiting?.reports.n ?? 0, pay: (waiting?.payouts.n ?? 0) + (waiting?.rewards.n ?? 0) };
  return (
    <nav aria-label="Pages in this section" className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      <ul className="flex min-w-max gap-1 border-b-2">
        {tabs.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={t.href === current ? "page" : undefined}
              className="-mb-0.5 inline-flex h-11 items-center gap-2 whitespace-nowrap border-b-4 border-transparent px-3 font-display font-semibold text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-primary"
            >
              {t.label}
              {t.count && counts[t.count] ? <Count n={counts[t.count]} /> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Count({ n }: { n: number }) {
  return <span className="min-w-6 rounded-full bg-gold-soft px-1.5 py-0.5 text-center text-xs font-semibold text-gold-ink tabular-nums">{n}</span>;
}

/** Shown in place of a page whose numbers could not be read. */
export function LoadFailed({ what }: { what: string }) {
  return (
    <p role="alert" className="game-card p-4">
      Couldn&apos;t load {what}. Press Refresh to try again. If this page is new, its database change may not be applied yet.
    </p>
  );
}
