/** Premium: one year of access for ₦1,200, paid over WhatsApp and switched on by hand in the admin. */
export const PREMIUM_PRICE_NAIRA = 1200;
export const PREMIUM_PRICE_KOBO = PREMIUM_PRICE_NAIRA * 100;
const WHATSAPP = "2348163037314";

export const isPremium = (until: string | null | undefined) => !!until && new Date(until).getTime() > Date.now();

/** A WhatsApp chat with the message already typed, naming the account so it can be found and upgraded. */
export function subscribeLink(who: { name: string; account: string }) {
  const text = `Hello JAMB Prep, I would like to subscribe to Premium for 1 year (₦${PREMIUM_PRICE_NAIRA.toLocaleString("en-NG")}).\nName: ${who.name}\nAccount: ${who.account}`;
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;
}
