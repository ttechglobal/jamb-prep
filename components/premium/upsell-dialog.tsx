"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FREE_TOPIC_LIMIT } from "@/lib/free-access";
import { PREMIUM_LENGTH, PREMIUM_PRICE_NAIRA } from "@/lib/premium";
import { cn } from "@/lib/utils";

/** The same bottom sheet the path uses: shown when a free student taps something that is on Premium. */
export function UpsellDialog({ open, onClose, what = "This topic" }: { open: boolean; onClose: () => void; what?: string }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className={cn(
          "top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-b-none rounded-t-3xl p-5 pb-6",
          "sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl",
        )}
      >
        <div className="flex items-center gap-3.5 pr-8">
          <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-gold text-gold-ink">
            <Lock className="size-6" strokeWidth={2.4} />
          </span>
          <DialogTitle className="font-display text-xl leading-tight font-semibold">{what} is on Premium</DialogTitle>
        </div>
        <DialogDescription className="leading-snug">
          Free accounts get the first {FREE_TOPIC_LIMIT} topics of every subject, plus Quick Five and the games. Premium opens every topic and unlimited mocks:
          ₦{PREMIUM_PRICE_NAIRA.toLocaleString("en-NG")} for {PREMIUM_LENGTH}.
        </DialogDescription>
        <Link href="/upgrade" className="mt-1 flex h-13 items-center justify-center rounded-2xl border-b-4 border-gold-edge bg-gold font-display text-lg font-semibold text-gold-ink">
          Subscribe
        </Link>
        <Button variant="ghost" size="lg" onClick={onClose}>
          Not now
        </Button>
      </DialogContent>
    </Dialog>
  );
}
