import "server-only";

/**
 * Sends one email through Resend. Needs RESEND_API_KEY and RESEND_FROM (an address on a domain verified in Resend,
 * like "JAMB Prep <no-reply@yourdomain.com>"). Returns false when it isn't set up or the send fails, so callers can fall back.
 */
export function emailConfigured() {
  return !!process.env.RESEND_API_KEY && !!process.env.RESEND_FROM;
}

export async function sendEmail(to: string, subject: string, html: string, text: string): Promise<boolean> {
  if (!emailConfigured()) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.RESEND_FROM, to: [to], subject, html, text }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
