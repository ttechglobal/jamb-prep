import Link from "next/link";
import { RANGES, seasons, type Window } from "@/lib/admin/window";

const group = "flex flex-wrap rounded-xl bg-muted p-1";
const item =
  "inline-flex h-9 items-center rounded-lg px-3 text-sm font-semibold text-muted-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-sm";

/** Picks the exam year and how far back a page looks. */
export function WindowNav({ path, window: w }: { path: string; window: Window }) {
  return (
    <div className="ml-auto flex flex-wrap items-center gap-2">
      <nav aria-label="Exam year" className={group}>
        {seasons().map((year) => (
          <Link key={year} href={`${path}?year=${year}&range=${w.range}`} aria-current={year === w.season ? "page" : undefined} className={item}>
            {year}
          </Link>
        ))}
      </nav>
      {w.current ? (
        <nav aria-label="Time range" className={group}>
          {RANGES.map((r) => (
            <Link key={r.id} href={`${path}?year=${w.season}&range=${r.id}`} aria-current={r.id === w.range ? "page" : undefined} className={item}>
              {r.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
