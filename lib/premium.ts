/** Premium: six months of access for ₦1,500, paid over WhatsApp and switched on by hand in the admin. */
export const PREMIUM_PRICE_NAIRA = 1500;
export const PREMIUM_PRICE_KOBO = PREMIUM_PRICE_NAIRA * 100;
export const PREMIUM_LENGTH = "6 months";
/** The smallest balance an ambassador can ask to be paid out. */
export const MIN_PAYOUT_NAIRA = 1000;
const WHATSAPP = "2348163037314";

export const isPremium = (until: string | null | undefined) => !!until && new Date(until).getTime() > Date.now();

/** A WhatsApp chat with the message already typed, naming the account so it can be found and upgraded. */
export function subscribeLink(who: { name: string; account: string }) {
  const text = [
    `Hello JAMB Prep, I would like to subscribe to Premium (₦${PREMIUM_PRICE_NAIRA.toLocaleString("en-NG")} for ${PREMIUM_LENGTH}).`,
    "",
    `Name: ${who.name}`,
    `Account: ${who.account}`,
    "",
    "Please send me the payment details.",
  ].join("\n");
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;
}
