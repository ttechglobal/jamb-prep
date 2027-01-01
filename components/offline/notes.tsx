"use client";

import { useSyncExternalStore } from "react";
import { oldSince, watchOld } from "@/lib/offline/saved";

const watchOnline = (fn: () => void) => {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
};

export const useOnline = () => useSyncExternalStore(watchOnline, () => navigator.onLine, () => true);

const NOTE = "rounded-2xl bg-warning-soft px-4 py-2.5 text-sm font-semibold text-gold-ink";

/** "9 Jan, 6:14pm" in the student's own time. */
const when = (at: number) => new Date(at).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Shown on a screen that is answering from a saved copy. Nothing when what is on screen is current. */
export function LastUpdated({ name, className }: { name: string; className?: string }) {
  const at = useSyncExternalStore(watchOld, () => oldSince(name), () => null);
  if (at === null) return null;
  return (
    <p role="status" className={`${NOTE} ${className ?? ""}`}>
      Last updated {when(at)}. Connect to the internet for the latest.
    </p>
  );
}

/** On Practice. Rounds still need the server; offline practice is a later step. */
export function OfflineLine() {
  if (useOnline()) return null;
  return (
    <p role="status" className={NOTE}>
      You&apos;re offline. Connect to the internet to start a round.
    </p>
  );
}
