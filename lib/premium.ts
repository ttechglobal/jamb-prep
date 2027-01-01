/**
 * Premium: six months of access, paid over WhatsApp and switched on by hand in the admin.
 * The price changes by itself on the date, so everything that names it asks `premiumPrice()`.
 * The database holds the same rule for the admin's default amount (20270101000001_plans_and_free_days.sql).
 */
export const FULL_PRICE_NAIRA = 2500;
export const CHRISTMAS_PRICE_NAIRA = 1500;
/** The Christmas price runs until 3 January 2027, 11:59pm in Lagos. */
export const CHRISTMAS_ENDS = Date.parse("2027-01-04T00:00:00+01:00");

export const isChristmasPrice = (now = Date.now()) => now < CHRISTMAS_ENDS;
export const premiumPrice = (now = Date.now()) => (isChristmasPrice(now) ? CHRISTMAS_PRICE_NAIRA : FULL_PRICE_NAIRA);
export const nairaText = (amount: number) => `₦${amount.toLocaleString("en-NG")}`;
export const PREMIUM_LENGTH = "6 months";

/** How long the Christmas price has left, in words: "Last 3 days", then "Ends tonight". */
export const offerTimeLeft = (now = Date.now()) => {
  const days = Math.ceil((CHRISTMAS_ENDS - now) / 86_400_000);
  return days > 1 ? `Last ${days} days` : "Ends tonight";
};

/** What changes once the offer ends, so a student can see why to pay now. */
export const AFTER_OFFER = `From 4 January the price is ${nairaText(FULL_PRICE_NAIRA)}.`;

/** How long a new account has Premium free. The database gives it; this is for the words. */
export const FREE_DAYS = 3;

/** The smallest balance an ambassador can ask to be paid out. */
export const MIN_PAYOUT_NAIRA = 1000;
export const WHATSAPP = "2348163037314";

export const isPremium = (until: string | null | undefined) => !!until && new Date(until).getTime() > Date.now();

/** Premium that is only the free days of a new account: nothing has been paid or given on top of them. */
export const onFreeDays = (until: string | null | undefined, freeUntil: string | null | undefined) =>
  isPremium(until) && !!freeUntil && new Date(until!).getTime() === new Date(freeUntil).getTime();

/** A WhatsApp chat with the message already typed, naming the account so it can be found and upgraded. */
export function subscribeLink(who: { name: string; account: string }) {
  const text = [
    `Hello JAMB Prep, I would like to subscribe to Premium (${nairaText(premiumPrice())} for ${PREMIUM_LENGTH}).`,
    "",
    `Name: ${who.name}`,
    `Account: ${who.account}`,
    "",
    "Please send me the payment details.",
  ].join("\n");
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;
}
