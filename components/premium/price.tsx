"use client";

import { Fragment } from "react";
import { isChristmasPrice, nairaText, planLength, premiumPlans, type Plan } from "@/lib/premium";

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

/** One line: "₦2,500 ₦1,500 for 6 months", or "₦1,500 for 2 months or ₦2,500 for 6 months". */
export function PriceText() {
  return premiumPlans().map((plan, i) => (
    <Fragment key={plan.months}>
      {i ? " or " : null}
      <Was plan={plan} />
      {nairaText(plan.price)} for {planLength(plan.months)}
    </Fragment>
  ));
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
      {isChristmasPrice() ? <p className="mt-0.5 text-xs font-bold">Christmas price, ends 3 January</p> : null}
    </div>
  );
}
