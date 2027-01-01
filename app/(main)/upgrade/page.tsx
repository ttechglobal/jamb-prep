"use client";

import Link from "next/link";
import { ArrowLeft, Check, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Was } from "@/components/premium/price";
import { track } from "@/lib/analytics";
import { useAppState } from "@/lib/app-state";
import { accountLabel } from "@/lib/auth/phone";
import { myOrganisation } from "@/lib/organisations/client";
import { isChristmasPrice, isPremium, nairaText, onFreeDays, planLength, premiumPlans, subscribeLink, type PlanMonths } from "@/lib/premium";
import { freeDaysEnd } from "@/lib/premium-dates";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const date = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });

const GAINS = [
  ["Community quizzes and mocks", "Free joins them in two weeks only"],
  ["Every monthly mock", "Free gets one, more by inviting friends"],
  ["Thousands of questions", "Free practice repeats a limited set"],
  ["Every Read and Learn topic", "Free opens three per subject"],
  ["The whole JAMB novel", "Free opens chapters 1 and 2"],
  ["Literature texts", "Free: one in full, the start of the rest"],
  ["Unlimited mock exams", "Free gets one a month"],
  ["Every game", "Free opens a few in each subject"],
];

/** The plans, what Premium adds, and one button that opens WhatsApp. We switch the account on by hand. */
export default function UpgradePage() {
  const { account, profile } = useAppState();
  const [until, setUntil] = useState<string | null | undefined>(undefined);
  const [freeUntil, setFreeUntil] = useState<string | null>(null);
  const [months, setMonths] = useState<PlanMonths | null>(null);

  const [sponsor, setSponsor] = useState<string | null>(null);
  useEffect(() => {
    if (!account) return;
    void myOrganisation().then((m) => setSponsor(m?.status === "placed" ? m.name : null), () => {});
    const db = supabase();
    void db.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return setUntil(null);
      const { data } = await db.from("profiles").select("premium_until, trial_until").eq("id", user.id).maybeSingle();
      const row = data as { premium_until: string | null; trial_until: string | null } | null;
      setFreeUntil(row?.trial_until ?? null);
      setUntil(row?.premium_until ?? null);
    });
  }, [account]);

  if (!account || !profile) return null;
  const active = isPremium(until);
  const free = onFreeDays(until, freeUntil);
  const plans = premiumPlans();
  const plan = plans.find((p) => p.months === months) ?? plans[0];
  const link = subscribeLink({ name: profile.displayName, account: accountLabel(account.email) }, plan);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-3">
      <Link href="/settings" className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-bold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back
      </Link>
      <h1 className="text-3xl font-semibold">Premium</h1>

      {active ? (
        <section className="game-card border-gold/60 bg-gold-soft p-4">
          <p className="flex items-center gap-2 font-display text-lg font-semibold text-gold-ink">
            <Check className="size-5" aria-hidden /> {free ? "Your free days are running" : "You\u2019re on Premium"}
          </p>
          <p className="mt-1 text-gold-ink">
            {free ? `Premium is free until ${freeDaysEnd(until!)}. Pay before then and you keep the days left.` : `Active until ${date.format(new Date(until!))}.`}
          </p>
          {sponsor ? <p className="mt-1 text-gold-ink">Sponsored by {sponsor}.</p> : null}
        </section>
      ) : null}

      <fieldset className="flex flex-col gap-2.5">
        <legend className="sr-only">Choose a plan</legend>
        {plans.map((p) => (
          <label
            key={p.months}
            className={cn("game-card flex items-center gap-3 px-4 py-3.5", p.months === plan.months ? "border-gold bg-gold-soft text-gold-ink" : "", plans.length > 1 && "cursor-pointer")}
          >
            <input type="radio" name="plan" className={cn("size-5 accent-primary", plans.length === 1 && "sr-only")} checked={p.months === plan.months} onChange={() => setMonths(p.months)} />
            <span className="flex-1 font-display text-lg font-semibold">{planLength(p.months)}</span>
            <span className="font-display text-2xl font-semibold">
              <Was plan={p} />
              {nairaText(p.price)}
            </span>
          </label>
        ))}
        {isChristmasPrice() ? <p className="text-center text-xs font-bold text-gold-ink">Christmas price, ends 3 January</p> : null}
      </fieldset>

      <ul className="game-card flex flex-col gap-2.5 p-3.5">
        {GAINS.map(([title, text]) => (
          <li key={title} className="flex items-start gap-2.5">
            <Check className="mt-0.5 size-5 shrink-0 text-primary" strokeWidth={3.2} aria-hidden />
            <span>
              <span className="block font-display text-base leading-tight font-semibold">{title}</span>
              <span className="block text-[0.8rem] text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>

      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => void track("subscribe_tap")}
        className="mt-2 flex h-14 items-center justify-center gap-2 rounded-2xl border-b-[5px] border-primary-edge bg-primary px-4 font-display text-lg font-semibold text-primary-foreground"
      >
        <MessageCircle className="size-5" aria-hidden /> {active && !free ? "Add more months" : "Get Premium"}
      </a>
      <p className="text-center text-xs text-muted-foreground">This opens WhatsApp. We switch your account on once we confirm your payment.</p>
    </div>
  );
}
