"use client";

import Link from "next/link";
import { ArrowLeft, Check, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useAppState } from "@/lib/app-state";
import { accountLabel } from "@/lib/auth/phone";
import { isPremium, PREMIUM_LENGTH, PREMIUM_PRICE_NAIRA, subscribeLink } from "@/lib/premium";
import { supabase } from "@/lib/supabase/client";

const date = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });

/** How to subscribe: message us on WhatsApp, we switch the account to Premium, usually within a few hours. */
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
          <p className="mt-1 text-gold-ink">Active until {date.format(new Date(until!))}. Thank you for supporting JAMB Prep.</p>
        </section>
      ) : null}

      <section className="game-card mt-4 p-4">
        <p className="font-display text-4xl font-semibold text-primary">
          ₦{PREMIUM_PRICE_NAIRA.toLocaleString("en-NG")}
          <span className="text-base font-medium text-muted-foreground"> for {PREMIUM_LENGTH}</span>
        </p>
        <p className="mt-2 text-muted-foreground">Everything on JAMB Prep is free to use for now. Premium is how you support it, and it will unlock more as we build it.</p>
      </section>

      <section className="game-card mt-4 p-4" aria-labelledby="how-t">
        <h2 id="how-t" className="text-lg font-semibold">How to subscribe</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5">
          <li>Tap the button below. It opens WhatsApp with your message ready.</li>
          <li>Send it. We reply with the account details to pay into.</li>
          <li>Pay, then tell us on WhatsApp that you have. We switch your account to Premium as soon as we confirm it.</li>
        </ol>
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary px-4 font-display text-lg font-semibold text-primary-foreground"
        >
          <MessageCircle className="size-5" aria-hidden /> {active ? "Add 6 more months on WhatsApp" : "Subscribe on WhatsApp"}
        </a>
        <p className="mt-2 text-center text-xs text-muted-foreground">Your name and the phone number or email you signed up with are in the message, so we can find your account.</p>
      </section>
    </div>
  );
}
