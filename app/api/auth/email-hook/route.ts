import { emailConfigured, sendEmail, siteUrl } from "@/lib/email/resend";
import { confirmEmailChange, confirmSignup, resetPassword, type Email } from "@/lib/email/templates";
import { validWebhook } from "@/lib/email/tokens";
import { isPhoneEmail } from "@/lib/auth/phone";

/**
 * Supabase's "Send Email" hook (Authentication > Hooks). Supabase calls this instead of sending its own plain email, so
 * sign-up confirmations and password resets leave through Resend with our wording.
 * Set the hook's URL to <site>/api/auth/email-hook and put its signing secret in SEND_EMAIL_HOOK_SECRET.
 */
interface Payload {
  user: { email?: string; new_email?: string };
  email_data: { token_hash: string; token_hash_new?: string; redirect_to: string; email_action_type: string };
}

const fail = (status: number, message: string) => Response.json({ error: { http_code: status, message } }, { status });

export async function POST(request: Request) {
  const secret = process.env.SEND_EMAIL_HOOK_SECRET;
  if (!secret) return fail(500, "SEND_EMAIL_HOOK_SECRET is not set");
  const raw = await request.text();
  const signed = validWebhook(raw, {
    id: request.headers.get("webhook-id"),
    timestamp: request.headers.get("webhook-timestamp"),
    signature: request.headers.get("webhook-signature"),
  }, secret);
  if (!signed) return fail(401, "bad signature");
  if (!emailConfigured()) return fail(500, "RESEND_API_KEY or RESEND_FROM is not set");

  let payload: Payload;
  try {
    payload = JSON.parse(raw) as Payload;
  } catch {
    return fail(400, "bad body");
  }
  const { user, email_data: data } = payload;
  const type = data.email_action_type;
  // A guest becoming a student has no current address: the link goes to the new one.
  const to = type === "email_change" ? (user.new_email ?? user.email) : user.email;
  if (!to) return fail(400, "no address");
  // A phone sign-in's stand-in address can never receive mail. Nothing to send, and nothing wrong.
  if (isPhoneEmail(to)) return Response.json({});

  const hash = type === "email_change" && user.email ? (data.token_hash_new ?? data.token_hash) : data.token_hash;
  const link = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/verify?token=${hash}&type=${type}&redirect_to=${encodeURIComponent(data.redirect_to)}`;

  // The logo and links come from the live site; the redirect Supabase was given is on the same site.
  let site = siteUrl();
  if (!site) {
    try {
      site = new URL(data.redirect_to).origin;
    } catch {}
  }
  const mail: Email | null =
    type === "signup" || type === "invite" ? confirmSignup(link, site) : type === "recovery" ? resetPassword(link, site) : type === "email_change" ? confirmEmailChange(link, site) : null;
  if (!mail) return fail(400, `no template for ${type}`);
  if (!(await sendEmail(to, mail))) return fail(502, "the email could not be sent");
  return Response.json({});
}
