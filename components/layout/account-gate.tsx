"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Splash } from "@/components/layout/splash";
import { useAppState } from "@/lib/app-state";

/**
 * The full app is for students who have signed up and finished setup.
 * Guests stay in the simple loop at /start: pick a subject, five questions, results.
 * While we find out which, the splash shows.
 */
export function AccountGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { hydrated, account, profile } = useAppState();
  const ready = hydrated && !!account && !!profile;
  // The splash fades over the first ready screen. Opened again once ready, there is no splash at all.
  const [splash, setSplash] = useState(!ready);

  useEffect(() => {
    if (!hydrated) return;
    if (!account) router.replace("/start");
    else if (!profile) router.replace("/onboarding");
  }, [account, hydrated, profile, router]);

  useEffect(() => {
    if (!ready || !splash) return;
    const timer = setTimeout(() => setSplash(false), 250);
    return () => clearTimeout(timer);
  }, [ready, splash]);

  return (
    <>
      {ready ? children : null}
      {splash || !ready ? <Splash leaving={ready} /> : null}
    </>
  );
}
