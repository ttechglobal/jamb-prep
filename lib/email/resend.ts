import "server-only";
import type { Email } from "@/lib/email/templates";
import { unsubscribeToken } from "@/lib/email/tokens";

/**
 * Sending through Resend. Needs RESEND_API_KEY and RESEND_FROM (an address on a domain verified in Resend, like
 * "JAMB Prep <no-reply@yourdomain.com>"). Nothing here throws: a failed send returns false, so a failed email can
 * never break sign-up, payment or anything else that asked for it.
 */
export function emailConfigured() {
  return !!process.env.RESEND_API_KEY && !!process.env.RESEND_FROM;
}

/** The live site address, with no trailing slash. Cron jobs and hooks have no request to read it from. */
export function siteUrl(fallback?: string) {
  return (process.env.SITE_URL ?? fallback ?? "").replace(/\/+$/, "");
}

/** The key that signs unsubscribe links. */
export const emailSecret = () => process.env.EMAIL_SECRET ?? process.env.CRON_SECRET ?? "";

export function unsubscribeUrl(userId: string, base = siteUrl()) {
  return `${base}/unsubscribe?u=${userId}&t=${unsubscribeToken(userId, emailSecret())}`;
}

export interface Outgoing {
  to: string;
  email: Email;
  /** Marketing only: adds the one-tap unsubscribe that Gmail and Yahoo require of bulk mail. */
  unsubscribe?: string;
}

const body = ({ to, email, unsubscribe }: Outgoing) => ({
  from: process.env.RESEND_FROM,
  to: [to],
  subject: email.subject,
  html: email.html,
  text: email.text,
  ...(unsubscribe
    ? { headers: { "List-Unsubscribe": `<${unsubscribe.replace("/unsubscribe?", "/api/unsubscribe?")}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }
    : {}),
});

async function post(path: string, payload: unknown) {
  try {
    const res = await fetch(`https://api.resend.com${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendEmail(to: string, email: Email, unsubscribe?: string): Promise<boolean> {
  if (!emailConfigured()) return false;
  return post("/emails", body({ to, email, unsubscribe }));
}

/** Up to 100 emails in one call (Resend allows about two calls a second). Returns whether the whole batch was accepted. */
export async function sendBatch(list: Outgoing[]): Promise<boolean> {
  if (!emailConfigured() || list.length === 0 || list.length > 100) return false;
  return post("/emails/batch", list.map(body));
}
