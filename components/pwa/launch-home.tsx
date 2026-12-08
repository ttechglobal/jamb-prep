"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { HOME_HREF } from "@/lib/path/flag";

const SEEN = "jp-launched";

/**
 * Phones that installed the app before the study plan still open it on Practice, because the home screen
 * icon keeps its old start address. Only the first page of a launch is moved, so the Practice tab still works.
 */
export function LaunchHome() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (sessionStorage.getItem(SEEN)) return;
    sessionStorage.setItem(SEEN, "1");
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone && pathname === "/practice") router.replace(HOME_HREF);
  }, [pathname, router]);

  return null;
}
