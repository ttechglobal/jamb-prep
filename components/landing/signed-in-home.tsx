"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAppState } from "@/lib/app-state";
import { HOME_HREF } from "@/lib/path/flag";

/** A signed-in student who opens the site goes to their study plan. Visitors stay on the landing page. */
export function SignedInHome() {
  const { account } = useAppState();
  const router = useRouter();

  useEffect(() => {
    if (account) router.replace(HOME_HREF);
  }, [account, router]);

  return null;
}
