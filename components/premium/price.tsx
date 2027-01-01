"use client";

import { Fragment } from "react";
import { AFTER_OFFER, isChristmasPrice, nairaText, offerTimeLeft, planLength, premiumPlans, type Plan } from "@/lib/premium";

/*
 * The price as students see it. It reads the clock, so use it only on screens drawn in the browser
 * (after the account has loaded, or in a dialog the student opened).
 */

/** The usual price, struck through, while an offer runs. */
export function Was({ plan }: { plan: Plan }) {
  return plan.was ? (
    <>
      <s className="text-[0.75em] opacity-65">
        <span className="sr-only">Usually </span>
        {nairaText(plan.was)}
      </s>{" "}
    </>
  ) : null;
}

/** While the Christmas price runs: how long is left, and what changes after it. Nothing afterwards. */
export function OfferNote({ className = "" }: { className?: string }) {
  return isChristmasPrice() ? (
    <p className={`text-xs leading-snug ${className}`}>
      <span className="block font-bold">{offerTimeLeft()}: ends 3 January, 11:59pm.</span>
      {AFTER_OFFER}
    </p>
  ) : null;
}

/** One line: "₦2,500 ₦1,500 for 6 months until 3 January", or "₦1,500 for 2 months or ₦2,500 for 6 months". */
export function PriceText() {
  return (
    <>
      {premiumPlans().map((plan, i) => (
        <Fragment key={plan.months}>
          {i ? " or " : null}
          <Was plan={plan} />
          {nairaText(plan.price)} for {planLength(plan.months)}
        </Fragment>
      ))}
      {isChristmasPrice() ? " until 3 January" : null}
    </>
  );
}

/** The price on gold, in the Premium card and prompt. */
export function PriceLine() {
  return (
    <div className="text-gold-ink">
      {premiumPlans().map((plan) => (
        <p key={plan.months} className="font-display text-2xl font-semibold">
          <Was plan={plan} />
          {nairaText(plan.price)} <span className="text-sm">for {planLength(plan.months)}</span>
        </p>
      ))}
      <OfferNote className="mt-1" />
    </div>
  );
}
