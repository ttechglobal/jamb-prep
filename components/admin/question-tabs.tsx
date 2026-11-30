import Link from "next/link";

const TABS = [
  { href: "/admin/questions", label: "Coverage" },
  { href: "/admin/questions/topics", label: "Topic frequency" },
  { href: "/admin/questions/import", label: "Import" },
];

/** The three question-bank pages, shown as one section. */
export function QuestionTabs({ current }: { current: string }) {
  return (
    <nav aria-label="Question bank" className="flex w-fit rounded-xl bg-muted p-1">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.href === current ? "page" : undefined}
          className="inline-flex h-9 items-center rounded-lg px-3 text-sm font-semibold text-muted-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-sm"
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
