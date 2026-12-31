"use client";

import Link from "next/link";
import { RANGE_COOKIE, RANGES, seasons, YEAR_COOKIE, type Window } from "@/lib/admin/window";

const group = "flex rounded-xl bg-muted p-1";
const item =
  "inline-flex h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-semibold text-muted-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-sm";

const keep = (name: string, value: string | number) => {
  document.cookie = `${name}=${value}; path=/admin; max-age=2592000; samesite=lax`;
};

/** Picks the exam year and how far back a page looks. Both are kept for the other pages, except a range picked on Today. */
export function WindowNav({ path, window: w, keepRange = true }: { path: string; window: Window; keepRange?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <nav aria-label="Exam year" className={group}>
        {seasons().map((year) => (
          <Link key={year} href={`${path}?year=${year}&range=${w.range}`} onClick={() => keep(YEAR_COOKIE, year)} aria-current={year === w.season ? "page" : undefined} className={item}>
            JAMB {year}
          </Link>
        ))}
      </nav>
      {w.current ? (
        <nav aria-label="Time range" className={group}>
          {RANGES.map((r) => (
            <Link
              key={r.id}
              href={`${path}?year=${w.season}&range=${r.id}`}
              onClick={() => (keepRange ? keep(RANGE_COOKIE, r.id) : undefined)}
              aria-current={r.id === w.range ? "page" : undefined}
              className={item}
            >
              {r.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
