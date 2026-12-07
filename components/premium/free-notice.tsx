"use client";

import { useEffect, useState } from "react";
import { usePremium } from "@/hooks/use-premium";
import { supabase } from "@/lib/supabase/client";

const KEY = "jp:free-limits-notice:v1";

/** Told once to a free student who practised before the limits: what changed, and what is safe. */
export function FreeNotice() {
  const premium = usePremium();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (premium) return;
    let live = true;
    try {
      if (localStorage.getItem(KEY)) return;
    } catch {
      return;
    }
    void supabase()
      .rpc("free_limits_notice")
      .then(({ data }) => {
        if (live && data === true) setShow(true);
      });
    return () => {
      live = false;
    };
  }, [premium]);

  if (!show || premium) return null;
  return (
    <section role="status" className="game-card border-gold bg-gold-soft p-3.5 text-gold-ink">
      <p className="text-sm font-semibold">
        Free practice now uses a limited set of questions, and three topics per subject are open to read. Your XP, streak and stars are safe.
      </p>
      <button
        type="button"
        className="mt-1 min-h-10 font-display font-semibold underline"
        onClick={() => {
          try {
            localStorage.setItem(KEY, "1");
          } catch {}
          setShow(false);
        }}
      >
        Got it
      </button>
    </section>
  );
}
