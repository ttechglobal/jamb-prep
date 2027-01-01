"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { bankVersion, watchBank } from "@/lib/offline/bank";
import { getRound } from "@/lib/offline/rounds";
import { ROUNDS_SENT } from "@/lib/offline/upload";

/** On a result marked on the phone, until it reaches the account. */
export function SavedHere({ id }: { id: string }) {
  const version = useSyncExternalStore(watchBank, bankVersion, () => 0);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    let live = true;
    const read = () =>
      getRound(id)
        .then((r) => live && setWaiting(!!r && !r.sent))
        .catch(() => {});
    void read();
    window.addEventListener(ROUNDS_SENT, read);
    return () => {
      live = false;
      window.removeEventListener(ROUNDS_SENT, read);
    };
  }, [id, version]);

  if (!waiting) return null;
  return (
    <p role="status" className="mt-3 rounded-xl bg-muted px-3 py-2.5 text-center text-sm font-medium">
      Saved on this phone. It will count on your account when you&apos;re online.
    </p>
  );
}
