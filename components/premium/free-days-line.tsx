"use client";

import { PremiumLine } from "@/components/premium/premium-card";
import { useAppState } from "@/lib/app-state";
import { CHRISTMAS_PRICE_NAIRA, isChristmasPrice, nairaText, onFreeDays } from "@/lib/premium";
import { freeDaysEnd } from "@/lib/premium-dates";

/** Says until when a new account has Premium free. Nothing once it has ended or been paid for. */
export function FreeDaysLine() {
  const { profile } = useAppState();
  if (!profile || !onFreeDays(profile.premiumUntil, profile.trialUntil)) return null;
  return (
    <PremiumLine>
      Premium is free for you until {freeDaysEnd(profile.premiumUntil!)}.{" "}
      {isChristmasPrice() ? `Pay by 3 January to get 6 months for ${nairaText(CHRISTMAS_PRICE_NAIRA)}. Your free days are kept.` : "Use it all."}
    </PremiumLine>
  );
}
