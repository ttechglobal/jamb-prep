"use client";

import { PremiumLine } from "@/components/premium/premium-card";
import { useAppState } from "@/lib/app-state";
import { onFreeDays } from "@/lib/premium";
import { freeDaysEnd } from "@/lib/premium-dates";

/** Says until when a new account has Premium free. Nothing once it has ended or been paid for. */
export function FreeDaysLine() {
  const { profile } = useAppState();
  if (!profile || !onFreeDays(profile.premiumUntil, profile.trialUntil)) return null;
  return <PremiumLine>Premium is free for you until {freeDaysEnd(profile.premiumUntil!)}. Use it all.</PremiumLine>;
}
