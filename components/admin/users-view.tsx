"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Drawer } from "@/components/admin/drawer";
import { ago, formatDate, Th } from "@/components/admin/period-nav";
import { UserPanelBody } from "@/components/admin/user-panel";
import { cameFrom, type Source } from "@/lib/admin/source";
import { accountLabel } from "@/lib/auth/phone";
import { isPremium } from "@/lib/premium";
import { cn } from "@/lib/utils";

export interface UserRow {
  id: string;
  name: string | null;
  email: string | null;
  joined: string;
  last_active: string | null;
  premium_until: string | null;
  /** Premium only because the account is new. */
  free_days?: boolean;
  rounds: number;
}

const SORTS = { recent: "Last active", rounds: "Most rounds", newest: "Newest" } as const;

/**
 * The whole list arrives in one call and is searched, sorted and filtered here in the browser, so none of
 * that costs the database anything. Opening a student loads just that one person.
 */
export function UsersView({
  rows,
  total,
  active,
  joined,
  sources,
  season,
  when,
}: {
  rows: UserRow[];
  total: number;
  active: string[];
  joined: string[];
  sources: Record<string, { source: Source; by: string | null }>;
  season: number;
  /** "in the last 30 days" */
  when: string;
}) {
  const [list, setList] = useState(rows);
  // A refresh hands down new rows. Search, sort and anything open stay as they were.
  const [from, setFrom] = useState(rows);
  if (from !== rows) {
    setFrom(rows);
    setList(rows);
  }
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("recent");
  const [group, setGroup] = useState<"all" | "active" | "joined" | "premium">("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const groups = useMemo(() => ({ active: new Set(active), joined: new Set(joined) }), [active, joined]);
  const tiles = [
    { key: "all", label: "All students", n: total, note: `in ${season}` },
    { key: "active", label: "Active", n: active.length, note: `practised ${when}` },
    { key: "joined", label: "New", n: joined.length, note: `joined ${when}` },
    { key: "premium", label: "Premium", n: list.filter((u) => !u.free_days && isPremium(u.premium_until)).length, note: "right now" },
  ] as const;

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return list
      .filter((u) => (group === "all" ? true : group === "premium" ? !u.free_days && isPremium(u.premium_until) : groups[group].has(u.id)))
      .filter((u) => !needle || `${u.name ?? ""} ${u.email ? accountLabel(u.email) : ""} ${u.email ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        if (sort === "rounds") return b.rounds - a.rounds;
        if (sort === "newest") return +new Date(b.joined) - +new Date(a.joined);
        return +new Date(b.last_active ?? 0) - +new Date(a.last_active ?? 0);
      });
  }, [list, q, sort, group, groups]);

  const open = list.find((u) => u.id === openId);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" role="group" aria-label="Show">
        {tiles.map((t) => (
          <button key={t.key} type="button" aria-pressed={group === t.key} onClick={() => setGroup(t.key)} className="game-card p-3 text-left aria-pressed:border-primary aria-pressed:bg-secondary">
            <span className="block text-sm font-semibold leading-tight text-muted-foreground">{t.label}</span>
            <span className="mt-1 block font-display text-3xl font-semibold leading-none tabular-nums">{t.n}</span>
            <span className="mt-1.5 block text-xs text-muted-foreground">{t.note}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2" role="search">
        <label className="relative min-w-0 flex-1 basis-60">
          <span className="sr-only">Search by name, phone or email</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone or email" className="h-11 w-full rounded-xl border-2 bg-background pl-9 pr-3" />
        </label>
        <div className="flex rounded-xl bg-muted p-1" role="group" aria-label="Sort">
          {(Object.keys(SORTS) as (keyof typeof SORTS)[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={k === sort}
              onClick={() => setSort(k)}
              className="inline-flex h-9 items-center rounded-lg px-3 text-sm font-semibold text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm"
            >
              {SORTS[k]}
            </button>
          ))}
        </div>
      </div>

      <section className="game-card overflow-x-auto">
        {shown.length ? (
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="border-b text-muted-foreground">
              <tr>
                <Th>Student</Th>
                <Th>Plan</Th>
                <Th>Joined</Th>
                <Th>Last active</Th>
                <Th>Came from</Th>
                <Th right>Rounds</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.map((u) => (
                <tr key={u.id} className={cn("cursor-pointer hover:bg-muted/50", u.id === openId && "bg-muted/50")} onClick={() => setOpenId(u.id)}>
                  <td className="px-3 py-2">
                    <button type="button" onClick={() => setOpenId(u.id)} className="text-left font-semibold text-primary underline-offset-2 hover:underline">
                      {u.name ?? "No name"}
                    </button>
                    <p className="text-xs text-muted-foreground">{u.email ? accountLabel(u.email) : "No contact"}</p>
                  </td>
                  <td className="px-3 py-2">
                    {isPremium(u.premium_until) ? (
                      <span className="whitespace-nowrap rounded-lg bg-gold-soft px-2 py-0.5 text-xs font-semibold text-gold-ink">{u.free_days ? "Free days" : "Premium"} to {formatDate(u.premium_until)}</span>
                    ) : (
                      <span className="text-muted-foreground">{u.premium_until ? "Expired" : "Free"}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">{formatDate(u.joined)}</td>
                  <td className="px-3 py-2">{ago(u.last_active)}</td>
                  <td className="px-3 py-2">{cameFrom(sources[u.id]?.source, sources[u.id]?.by)}</td>
                  <td className="px-3 py-2 text-right font-semibold">{u.rounds}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="p-4 text-muted-foreground">{list.length ? "Nobody matches that." : "Nobody has signed up yet."}</p>
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        Showing {shown.length}. Rounds are the ones started {when}.
      </p>

      {open ? (
        <Drawer title={open.name ?? "Student"} onClose={() => setOpenId(null)}>
          <UserPanelBody id={open.id} onPremiumChange={(id, until) => setList((l) => l.map((u) => (u.id === id ? { ...u, premium_until: until, free_days: false } : u)))} />
        </Drawer>
      ) : null}
    </>
  );
}
