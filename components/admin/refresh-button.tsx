"use client";

import { RefreshCw } from "lucide-react";
import { useTransition } from "react";
import { refreshAdmin } from "@/app/admin/actions";
import { cn } from "@/lib/utils";

const time = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });

/** Reads the numbers from the database again, in place of the copy kept for ten minutes. */
export function RefreshButton({ at }: { at?: string }) {
  const [pending, start] = useTransition();

  return (
    <span className="inline-flex items-center gap-2">
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => refreshAdmin())}
      className="inline-flex h-11 items-center gap-2 rounded-xl border-2 px-3 text-sm font-semibold hover:bg-muted disabled:opacity-60"
    >
      <RefreshCw className={cn("size-4", pending && "animate-spin motion-reduce:animate-none")} aria-hidden />
      {pending ? "Refreshing…" : "Refresh"}
    </button>
      {at ? <span className="text-xs text-muted-foreground">as of {time.format(new Date(at))}</span> : null}
    </span>
  );
}
