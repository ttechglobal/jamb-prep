"use client";

import { useState } from "react";
import { AdminCard } from "@/components/admin/card";
import { Th } from "@/components/admin/period-nav";
import { Button } from "@/components/ui/button";

export interface Entry {
  name: string;
  course: string | null;
  score: number | null;
  left: number | null;
  new: boolean;
  account: boolean;
  cameBack: boolean;
}

const FIRST = 10;
const FILTERS = [
  { key: "all", label: "Everyone", has: () => true },
  { key: "new", label: "New", has: (e: Entry) => e.new },
  { key: "lost", label: "New, no account", has: (e: Entry) => e.new && !e.account },
  { key: "unfinished", label: "Not handed in", has: (e: Entry) => e.score === null },
] as const;

/** Who sat a mock, best score first, ten at a time. */
export function MockEntries({ entries, started }: { entries: Entry[]; started: number }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [all, setAll] = useState(false);
  const rows = entries.filter(FILTERS.find((f) => f.key === filter)!.has);

  return (
    <AdminCard title="Who sat it" sub={started > entries.length ? `The top ${entries.length} of ${started}, by score.` : "Best score first."}>
      <div className="mt-3 flex flex-wrap gap-1" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={f.key === filter}
            onClick={() => setFilter(f.key)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border-2 px-3 text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:text-primary"
          >
            {f.label} <span className="tabular-nums">{entries.filter(f.has).length}</span>
          </button>
        ))}
      </div>
      {rows.length ? (
        <table className="mt-3 w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b text-muted-foreground">
            <tr>
              <Th>Student</Th>
              <Th right>Score</Th>
              <Th>New</Th>
              <Th>Account</Th>
              <Th>Came back</Th>
              <Th right>Left the page</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(all ? rows : rows.slice(0, FIRST)).map((e, i) => (
              <tr key={i}>
                <td className="px-3 py-2">
                  <span className="font-semibold">{e.name}</span>
                  {e.course ? <span className="block text-xs text-muted-foreground">{e.course}</span> : null}
                </td>
                <td className="px-3 py-2 text-right font-display text-lg font-semibold tabular-nums">{e.score ?? <span className="font-sans text-sm font-normal text-muted-foreground">not in</span>}</td>
                <td className="px-3 py-2">{e.new ? "New" : ""}</td>
                <td className="px-3 py-2">{e.account ? "Yes" : <span className="text-muted-foreground">No</span>}</td>
                <td className="px-3 py-2">{e.cameBack ? "Yes" : <span className="text-muted-foreground">No</span>}</td>
                <td className="px-3 py-2 text-right tabular-nums">{e.left ? `${e.left} ${e.left === 1 ? "time" : "times"}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Nobody here.</p>
      )}
      {rows.length > FIRST ? (
        <Button variant="ghost" size="lg" className="mt-1" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </Button>
      ) : null}
    </AdminCard>
  );
}
