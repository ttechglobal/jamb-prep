"use client";

import { useEffect, useState } from "react";
import { useAppState } from "@/lib/app-state";
import { lagosMonthStartISO } from "@/lib/free-access";
import { deviceMocks } from "@/lib/offline/engine";
import { isPremium } from "@/lib/premium";
import { supabase } from "@/lib/supabase/client";

/** Whether this student has Premium right now. A guest, or a student whose Premium has run out, does not. */
export function usePremium() {
  const { profile } = useAppState();
  return isPremium(profile?.premiumUntil);
}

/** How many mock exams this student has started this month (Lagos time), or null while it loads. */
export function useMocksThisMonth() {
  const { isGuest } = useAppState();
  const [used, setUsed] = useState<number | null>(null);

  useEffect(() => {
    if (isGuest) return;
    let live = true;
    // With no internet the phone counts, at once: the server would be asked several times before giving up.
    if (!navigator.onLine) {
      deviceMocks()
        .catch(() => 0)
        .then((n) => live && setUsed(n));
      return () => {
        live = false;
      };
    }
    supabase()
      .from("practice_sessions")
      .select("id", { count: "exact", head: true })
      .eq("mode", "mock")
      .gte("started_at", lagosMonthStartISO())
      .then(({ count, error }) => {
        // On a failure, let the start button go ahead: the database makes the final call.
        if (live) setUsed(error ? 0 : (count ?? 0));
      });
    return () => {
      live = false;
    };
  }, [isGuest]);

  return isGuest ? 0 : used;
}
