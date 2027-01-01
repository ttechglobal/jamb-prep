"use client";

import { AFTER_OFFER, FULL_PRICE_NAIRA, isChristmasPrice, nairaText, offerTimeLeft, PREMIUM_LENGTH, premiumPrice } from "@/lib/premium";

/*
 * The price as students see it. It reads the clock, so use it only on screens drawn in the browser
 * (after the account has loaded, or in a dialog the student opened).
 */

/** The usual price, struck through, while the offer runs. */
export function Was() {
  return isChristmasPrice() ? (
    <>
      <s className="text-[0.75em] opacity-65">
        <span className="sr-only">Usually </span>
        {nairaText(FULL_PRICE_NAIRA)}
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

/** One line: "₦2,500 ₦1,500 for 6 months until 3 January", then "₦2,500 for 6 months". */
export function PriceText() {
  return (
    <>
      <Was />
      {nairaText(premiumPrice())} for {PREMIUM_LENGTH}
      {isChristmasPrice() ? " until 3 January" : null}
    </>
  );
}

/** The price on gold, in the Premium card and prompt. */
export function PriceLine() {
  return (
    <div className="text-gold-ink">
      <p className="font-display text-2xl font-semibold">
        <Was />
        {nairaText(premiumPrice())} <span className="text-sm">for {PREMIUM_LENGTH}</span>
      </p>
      <OfferNote className="mt-1" />
    </div>
  );
}
