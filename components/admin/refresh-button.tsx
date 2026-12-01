"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { cn } from "@/lib/utils";

/** Reads the page's numbers again without reloading the browser tab. */
export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => router.refresh())}
      className="inline-flex h-11 items-center gap-2 rounded-xl border-2 px-3 text-sm font-semibold hover:bg-muted disabled:opacity-60"
    >
      <RefreshCw className={cn("size-4", pending && "animate-spin motion-reduce:animate-none")} aria-hidden />
      {pending ? "Refreshing…" : "Refresh"}
    </button>
  );
}
