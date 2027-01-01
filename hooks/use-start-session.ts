"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AccountRequiredError, PremiumRequiredError, data } from "@/lib/data";
import { sessionPath } from "@/lib/offline/route";
import type { SessionConfig } from "@/lib/types";

export function useStartSession() {
  const router = useRouter();
  const [starting, setStarting] = useState(false);

  // Next keeps visited pages alive in the background, so a page revisited later must not
  // come back still "starting". Effect cleanup runs when the page is hidden.
  useEffect(() => () => setStarting(false), []);

  async function start(config: SessionConfig) {
    if (starting) return;
    setStarting(true);
    try {
      const session = await data.startSession(config);
      router.push(sessionPath(session.id));
    } catch (err) {
      if (err instanceof AccountRequiredError) {
        router.push("/start");
        return;
      }
      if (err instanceof PremiumRequiredError) {
        // The Premium page needs internet, so offline they stay where they are.
        if (!navigator.onLine) {
          toast("That one is on Premium. Connect to the internet to get it.");
          setStarting(false);
          return;
        }
        toast("That one is on Premium.");
        router.push("/upgrade");
        return;
      }
      toast.error(err instanceof Error ? err.message : "Couldn't start practice. Check your connection and try again.");
      setStarting(false);
    }
  }

  return { start, starting };
}
