"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { HOME_HREF } from "@/lib/path/flag";

const SEEN = "jp-launched";

/**
 * Phones that installed the app while the study plan was home still open it there, because the home screen
 * icon keeps its old start address. Only the first page of a launch is moved, so the Plan tab still works.
 * A plan address with a query (a link back to a quiz) is left alone.
 */
export function LaunchHome() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (sessionStorage.getItem(SEEN)) return;
    sessionStorage.setItem(SEEN, "1");
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone && pathname === "/plan" && !window.location.search) router.replace(HOME_HREF);
  }, [pathname, router]);

  return null;
}
