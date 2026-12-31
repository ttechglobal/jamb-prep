/**
 * Premium: six months of access, paid over WhatsApp and switched on by hand in the admin.
 * The price changes by itself on the date, so everything that names it asks `premiumPrice()`.
 * The database holds the same rule for the admin's default amount (20261231000001_christmas_price_to_3_january.sql).
 */
export const FULL_PRICE_NAIRA = 2500;
export const CHRISTMAS_PRICE_NAIRA = 1500;
/** The Christmas price runs until 3 January 2027, 11:59pm in Lagos. */
export const CHRISTMAS_ENDS = Date.parse("2027-01-04T00:00:00+01:00");

export const isChristmasPrice = (now = Date.now()) => now < CHRISTMAS_ENDS;
export const premiumPrice = (now = Date.now()) => (isChristmasPrice(now) ? CHRISTMAS_PRICE_NAIRA : FULL_PRICE_NAIRA);
export const nairaText = (amount: number) => `₦${amount.toLocaleString("en-NG")}`;
export const PREMIUM_LENGTH = "6 months";
/** The smallest balance an ambassador can ask to be paid out. */
export const MIN_PAYOUT_NAIRA = 1000;
export const WHATSAPP = "2348163037314";

export const isPremium = (until: string | null | undefined) => !!until && new Date(until).getTime() > Date.now();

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
