"use client";

import { PremiumLine } from "@/components/premium/premium-card";
import { usePremium } from "@/hooks/use-premium";
import { useAppState } from "@/lib/app-state";
import { CHRISTMAS_PRICE_NAIRA, FULL_PRICE_NAIRA, isChristmasPrice, nairaText, offerTimeLeft } from "@/lib/premium";

/**
 * The quiet reminder, shown to a signed-in student on the free plan: the questions are a limited set, Premium opens more.
 * No request is made, so it can sit on any screen. Never gives a number of questions (see lib/free-access.ts).
 */
export function FreePlanLine({ children }: { children?: React.ReactNode }) {
  const { profile, isGuest } = useAppState();
  const premium = usePremium();
  if (!profile || isGuest || premium) return null;
  const usual = isChristmasPrice()
    ? `${offerTimeLeft()}: 6 months of Premium for ${nairaText(CHRISTMAS_PRICE_NAIRA)}. From 4 January it is ${nairaText(FULL_PRICE_NAIRA)}.`
    : "You are on the free plan. Get Premium for more questions.";
  return <PremiumLine>{children ?? usual}</PremiumLine>;
}
