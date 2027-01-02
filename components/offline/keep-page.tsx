"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { storedMember } from "@/lib/offline/saved";

/** Asks the service worker to keep a reading or progress page once opened, so it opens again with no internet. */
export function KeepPage() {
  const path = usePathname();

  useEffect(() => {
    if (!/^\/(read|progress)\//.test(path) || !navigator.onLine || !storedMember()) return;
    const timer = setTimeout(() => navigator.serviceWorker?.controller?.postMessage({ type: "keep", path }), 1500);
    return () => clearTimeout(timer);
  }, [path]);

  return null;
}
