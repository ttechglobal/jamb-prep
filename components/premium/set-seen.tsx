"use client";

import { useEffect, useState } from "react";
import { FreePlanLine } from "@/components/premium/free-line";
import { PremiumCard } from "@/components/premium/premium-card";
import { usePremium } from "@/hooks/use-premium";
import { SUBJECTS } from "@/lib/catalog";
import { supabase } from "@/lib/supabase/client";

/** Shown once a free student has met every question in a subject's free set. Practice stays open; they repeat. */
export function SetSeenCard({ subjectId }: { subjectId: string }) {
  const premium = usePremium();
  const [seen, setSeen] = useState(false);
  const name = SUBJECTS.find((s) => s.id === subjectId)?.shortName ?? "";

  useEffect(() => {
    if (premium) return;
    let live = true;
    void supabase()
      .rpc("free_set_seen", { p_subject: subjectId })
      .then(({ data }) => {
        if (live) setSeen(data === true);
      });
    return () => {
      live = false;
    };
  }, [premium, subjectId]);

  if (premium) return null;
  if (!seen) return <div className="mt-3"><FreePlanLine>Free rounds use a limited set of questions. Premium opens many more.</FreePlanLine></div>;
  return (
    <div className="mt-3 space-y-2">
      <p className="text-[0.95rem] text-muted-foreground">You have seen all the free {name} questions. From here they repeat.</p>
      <PremiumCard title="See questions you have not met">Premium opens thousands of questions, plus every topic and lesson.</PremiumCard>
    </div>
  );
}
