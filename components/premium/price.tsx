"use client";

import { FULL_PRICE_NAIRA, isChristmasPrice, nairaText, PREMIUM_LENGTH, premiumPrice } from "@/lib/premium";

/*
 * The price as students see it. It reads the clock, so use it only on screens drawn in the browser
 * (after the account has loaded, or in a dialog the student opened).
 */

/** One line: "₦2,500 ₦1,500 for 6 months", with the old price struck through while the Christmas price runs. */
export function PriceText() {
  const offer = isChristmasPrice();
  return (
    <>
      {offer ? (
        <>
          <s className="opacity-60">
            <span className="sr-only">Usually </span>
            {nairaText(FULL_PRICE_NAIRA)}
          </s>{" "}
        </>
      ) : null}
      {nairaText(premiumPrice())} for {PREMIUM_LENGTH}
    </>
  );
}

/** The price on gold: in the Premium card, and large and centred on the Premium page. */
export function PriceLine({ large = false }: { large?: boolean }) {
  const offer = isChristmasPrice();
  return (
    <div className={large ? "text-center text-gold-ink" : "text-gold-ink"}>
      <p className={`font-display font-semibold ${large ? "text-4xl" : "text-2xl"}`}>
        {offer ? (
          <>
            <s className="text-[0.65em] opacity-70">
              <span className="sr-only">Usually </span>
              {nairaText(FULL_PRICE_NAIRA)}
            </s>{" "}
          </>
        ) : null}
        {nairaText(premiumPrice())} <span className="text-sm">for {PREMIUM_LENGTH}</span>
      </p>
      {offer ? <p className="mt-0.5 text-xs font-bold">Christmas price, ends 31 December</p> : null}
    </div>
  );
}
