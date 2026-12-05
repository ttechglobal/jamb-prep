"use client";

import Link from "next/link";
import { ArrowLeft, Check, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { useAppState } from "@/lib/app-state";
import { accountLabel } from "@/lib/auth/phone";
import { isPremium, PREMIUM_LENGTH, PREMIUM_PRICE_NAIRA, subscribeLink } from "@/lib/premium";
import { supabase } from "@/lib/supabase/client";

const date = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });

/** One button: it opens WhatsApp with the message ready, and we switch the account to Premium by hand. */
export default function UpgradePage() {
  const { account, profile } = useAppState();
  const [until, setUntil] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    if (!account) return;
    const db = supabase();
    void db.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return setUntil(null);
      const { data } = await db.from("profiles").select("premium_until").eq("id", user.id).maybeSingle();
      setUntil((data as { premium_until: string | null } | null)?.premium_until ?? null);
    });
  }, [account]);

  if (!account || !profile) return null;
  const active = isPremium(until);
  const link = subscribeLink({ name: profile.displayName, account: accountLabel(account.email) });

  return (
    <div className="mx-auto max-w-xl">
      <Link href="/settings" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back
      </Link>
      <h1 className="mt-1 text-3xl font-semibold">Premium</h1>

      {active ? (
        <section className="game-card mt-4 border-gold/60 bg-gold-soft p-4">
          <p className="flex items-center gap-2 font-display text-lg font-semibold text-gold-ink">
            <Check className="size-5" aria-hidden /> You&apos;re on Premium
          </p>
          <p className="mt-1 text-gold-ink">Active until {date.format(new Date(until!))}.</p>
        </section>
      ) : null}

      <section className="game-card mt-4 p-5 text-center">
        <p className="font-display text-4xl font-semibold text-primary">₦{PREMIUM_PRICE_NAIRA.toLocaleString("en-NG")}</p>
        <p className="font-medium text-muted-foreground">for {PREMIUM_LENGTH}</p>
        <p className="mt-3 font-display text-lg font-semibold">Every topic and unlimited mocks</p>
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void track("subscribe_tap")}
          className="mt-4 flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary px-4 font-display text-lg font-semibold text-primary-foreground"
        >
          <MessageCircle className="size-5" aria-hidden /> {active ? "Add 6 more months" : "Subscribe"}
        </a>
        <p className="mt-2 text-xs text-muted-foreground">Opens WhatsApp. Send the message and we&apos;ll take it from there.</p>
      </section>
    </div>
  );
}
