import { createHmac, timingSafeEqual } from "node:crypto";

// Pure helpers (no framework imports), so they can be tested on their own: tests/email.test.mjs.

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** The signature on an unsubscribe link. It proves the link was made by us for that student, so no one can unsubscribe others. */
export const unsubscribeToken = (userId: string, secret: string) =>
  createHmac("sha256", secret).update(`unsubscribe:${userId}`).digest("hex").slice(0, 32);

export const validUnsubscribe = (userId: string, token: string, secret: string) => same(unsubscribeToken(userId, secret), token);

/**
 * Checks a request signed the "Standard Webhooks" way, which is how Supabase signs its Send Email hook.
 * The secret looks like "v1,whsec_<base64>". Requests older than five minutes are refused.
 */
export function validWebhook(body: string, headers: { id: string | null; timestamp: string | null; signature: string | null }, secret: string, now = Date.now()) {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return false;
  const sent = Number(timestamp) * 1000;
  if (!Number.isFinite(sent) || Math.abs(now - sent) > 5 * 60 * 1000) return false;
  const key = Buffer.from(secret.replace(/^v1,whsec_/, "").replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return signature.split(" ").some((part) => {
    const [version, value] = part.split(",");
    return version === "v1" && !!value && same(value, expected);
  });
}
