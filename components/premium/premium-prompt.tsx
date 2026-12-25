"use client";

import { Crown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { PriceLine } from "@/components/premium/price";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAppState } from "@/lib/app-state";
import { isFocusedPage } from "@/lib/games/session-route";
import { isPremium } from "@/lib/premium";
import { dayKey } from "@/lib/study/focus-log";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** How many finished rounds before a free student is told the questions are a limited set. */
const ROUNDS_FIRST = 3;
const SEEN = "jp:premium-prompt-day";
/** Long enough for the student to settle in before being asked anything. */
const DELAY_MS = 8_000;

/**
 * Once a day, a signed-in free student who has practised for a while is told they are on a limited set of
 * questions, with the price and one button. Never over a game or a lesson, and never a question count.
 */
export function PremiumPrompt() {
  const { isGuest, profile } = useAppState();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const quiet = isFocusedPage(pathname);
  const ask = !!profile && !isGuest && !isPremium(profile.premiumUntil) && !quiet;

  useEffect(() => {
    if (!ask) return;
    try {
      if (localStorage.getItem(SEEN) === dayKey()) return;
    } catch {
      return;
    }
    let live = true;
    const id = window.setTimeout(async () => {
      const db = supabase();
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!user) return;
      // Asked of the database, so a paying student on a new phone is never shown this while their account loads.
      const [account, rounds] = await Promise.all([
        db.from("profiles").select("premium_until").eq("id", user.id).maybeSingle(),
        db.from("practice_sessions").select("id", { count: "exact", head: true }).eq("status", "submitted"),
      ]);
      if (!live || account.error || rounds.error) return;
      if (isPremium((account.data as { premium_until: string | null } | null)?.premium_until)) return;
      if ((rounds.count ?? 0) < ROUNDS_FIRST) return;
      localStorage.setItem(SEEN, dayKey());
      // One ask per visit: the install and reminder nudge waits for another time.
      sessionStorage.setItem("jp:nudged", "1");
      setOpen(true);
    }, DELAY_MS);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, [ask]);

  return (
    <Dialog open={open && ask && pathname !== "/upgrade"} onOpenChange={setOpen}>
      <DialogContent
        className={cn(
          "top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-b-none rounded-t-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]",
          "sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl",
        )}
      >
        <span aria-hidden className="grid size-14 place-items-center rounded-full bg-gold text-gold-ink">
          <Crown className="size-7" strokeWidth={2.4} />
        </span>
        <DialogTitle className="font-display text-2xl leading-tight font-semibold">You&apos;re practising with a limited set of questions</DialogTitle>
        <DialogDescription className="text-base">
          Get Premium to access thousands more questions and go into JAMB better prepared.
        </DialogDescription>
        <div className="rounded-2xl border-2 border-gold bg-gold-soft px-3.5 py-3">
          <PriceLine />
        </div>
        <Link href="/upgrade" onClick={() => setOpen(false)} className={buttonVariants({ size: "xl", variant: "gold", className: "w-full" })}>
          Get Premium
        </Link>
        <Button variant="ghost" size="lg" onClick={() => setOpen(false)}>
          Not now
        </Button>
      </DialogContent>
    </Dialog>
  );
}
