"use client";

import { useState } from "react";
import { Person } from "@/components/admin/person";
import { Button } from "@/components/ui/button";
import type { TodayPage } from "@/lib/admin/home";
import { cameFrom } from "@/lib/admin/source";
import { accountLabel } from "@/lib/auth/phone";

const FIRST = 8;
const time = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });
const day = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "Africa/Lagos" });

/** The first few rows, with the rest one tap away. */
function Short<T extends { id: string }>({ rows, empty, children }: { rows: T[]; empty: string; children: (row: T) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="mt-2 text-sm text-muted-foreground">{empty}</p>;
  return (
    <>
      <ul className="mt-2 divide-y text-sm">
        {(all ? rows : rows.slice(0, FIRST)).map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-2">
            {children(r)}
          </li>
        ))}
      </ul>
      {rows.length > FIRST ? (
        <Button variant="ghost" size="lg" className="mt-1" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </Button>
      ) : null}
    </>
  );
}

export function PractisedList({ rows, today, empty }: { rows: TodayPage["practised"]; today: boolean; empty: string }) {
  return (
    <Short rows={rows} empty={empty}>
      {(r) => (
        <>
          <div className="min-w-0">
            <Person id={r.id} name={r.name} />
            {r.is_new ? <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">New</span> : null}
            <p className="text-xs text-muted-foreground">{(today ? time : day).format(new Date(r.last))}</p>
          </div>
          <p className="shrink-0 text-right">
            <span className="font-semibold tabular-nums">{r.answered}</span> {r.answered === 1 ? "question" : "questions"}
            <span className="block text-xs text-muted-foreground">{r.marked ? `${Math.round((r.correct / r.marked) * 100)}% right` : "not marked yet"}</span>
          </p>
        </>
      )}
    </Short>
  );
}

export function NewcomerList({ rows, today, empty }: { rows: TodayPage["newcomers"]; today: boolean; empty: string }) {
  return (
    <Short rows={rows} empty={empty}>
      {(r) => (
        <>
          <div className="min-w-0">
            <Person id={r.id} name={r.name} />
            <p className="truncate text-xs text-muted-foreground">
              {(today ? time : day).format(new Date(r.joined))}
              {r.email ? ` · ${accountLabel(r.email)}` : ""}
            </p>
          </div>
          <p className="shrink-0 text-right">
            {cameFrom(r.source, r.by_name)}
            <span className="block text-xs text-muted-foreground">{r.practised ? "has practised" : "not practised yet"}</span>
          </p>
        </>
      )}
    </Short>
  );
}
