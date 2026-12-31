"use client";

import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { findStudents, type Found } from "@/app/admin/actions";
import { Drawer } from "@/components/admin/drawer";
import { UserPanelBody } from "@/components/admin/user-panel";
import { accountLabel } from "@/lib/auth/phone";
import { cn } from "@/lib/utils";

const nothing = () => {};

/** Finds any student from any page, then shows everything about them in the same panel. */
export function FindStudent({ compact }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Found | null>(null);
  const [q, setQ] = useState("");
  const [result, setResult] = useState<{ q: string; rows: Found[]; error?: string } | null>(null);
  const wanted = q.trim();

  useEffect(() => {
    if (wanted.length < 2) return;
    let live = true;
    // Waits for a pause in typing, so a name costs one search and not one per letter.
    const timer = setTimeout(async () => {
      const r = await findStudents(wanted);
      if (live) setResult({ q: wanted, rows: r.data ?? [], error: r.error });
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [wanted]);

  function close() {
    setOpen(false);
    setPicked(null);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Find a student"
        className={cn("inline-flex h-11 items-center gap-2 rounded-xl text-sm font-semibold hover:bg-muted", compact ? "w-11 justify-center" : "w-full border-2 px-3 text-muted-foreground")}
      >
        <Search className={compact ? "size-5" : "size-4"} aria-hidden />
        {compact ? null : "Find a student"}
      </button>
      {open ? (
        <Drawer title={picked ? (picked.name ?? "Student") : "Find a student"} onClose={close}>
          {picked ? (
            <>
              <button type="button" onClick={() => setPicked(null)} className="min-h-11 text-sm font-semibold text-primary hover:underline">
                Back to the search
              </button>
              <UserPanelBody id={picked.id} onPremiumChange={nothing} />
            </>
          ) : (
            <>
              <label className="relative block">
                <span className="sr-only">Name, phone or email</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or email" className="h-12 w-full rounded-xl border-2 bg-background pl-9 pr-3 text-base" />
              </label>
              <div aria-live="polite">
                {wanted.length < 2 ? (
                  <p className="text-sm text-muted-foreground">Type at least 2 letters or numbers.</p>
                ) : result?.q !== wanted ? (
                  <p className="text-sm text-muted-foreground">Looking…</p>
                ) : result.error ? (
                  <p role="alert">{result.error}</p>
                ) : result.rows.length ? (
                  <ul className="divide-y">
                    {result.rows.map((r) => (
                      <li key={r.id}>
                        <button type="button" onClick={() => setPicked(r)} className="w-full rounded-lg px-2 py-2.5 text-left hover:bg-muted">
                          <span className="block font-semibold">{r.name ?? "No name"}</span>
                          <span className="block text-sm text-muted-foreground">{r.email ? accountLabel(r.email) : "No contact"}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">Nobody matches that.</p>
                )}
              </div>
            </>
          )}
        </Drawer>
      ) : null}
    </>
  );
}
