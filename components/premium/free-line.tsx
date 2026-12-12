"use client";

import { PremiumLine } from "@/components/premium/premium-card";
import { usePremium } from "@/hooks/use-premium";
import { useAppState } from "@/lib/app-state";

/**
 * The quiet reminder, shown to a signed-in student on the free plan: the questions are a limited set, Premium opens more.
 * No request is made, so it can sit on any screen. Never gives a number of questions (see lib/free-access.ts).
 */
export function FreePlanLine({ children }: { children?: React.ReactNode }) {
  const { profile, isGuest } = useAppState();
  const premium = usePremium();
  if (!profile || isGuest || premium) return null;
  return <PremiumLine>{children ?? "You are on the free plan, so questions are limited. Get Premium for many more."}</PremiumLine>;
}
