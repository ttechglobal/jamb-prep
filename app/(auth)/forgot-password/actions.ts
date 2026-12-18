"use server";

import { headers } from "next/headers";
import { adminDb } from "@/lib/admin/auth";
import { emailConfigured, sendEmail, siteUrl } from "@/lib/email/resend";
import { resetPassword } from "@/lib/email/templates";
import { normalisePhone, phoneToEmail } from "@/lib/auth/phone";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * A student who can't get a reset email asks for help. This only records the request: it never changes a password and
 * never says whether an account exists. The owner checks it is really the student before sending a link.
 */
export async function requestPasswordHelp(typedLogin: string, typedContact: string): Promise<{ error?: string; ok?: true }> {
  const phone = normalisePhone(typedLogin.trim());
  const login = phone ? phoneToEmail(phone) : typedLogin.trim().toLowerCase();
  if (!phone && !EMAIL_RE.test(login)) return { error: "Enter your phone number or email address." };

  const contact = normalisePhone(typedContact.trim());
  if (!contact) return { error: "Enter a Nigerian phone number we can reach you on, like 0801 234 5678." };

  const db = adminDb();
  // Asking again just updates the contact number on the request already waiting.
  const open = await db.from("password_reset_requests").select("id").eq("login", login).eq("status", "open").maybeSingle();
  const { error } = open.data
    ? await db.from("password_reset_requests").update({ contact, created_at: new Date().toISOString() }).eq("id", open.data.id)
    : await db.from("password_reset_requests").insert({ login, contact });
  if (error) return { error: "Couldn't send your request. Check your connection and try again." };
  return { ok: true };
}

// One email per address a minute, so the form can't be used to flood someone's inbox. Each server instance keeps its own count.
const lastSent = new Map<string, number>();

/**
 * Emails a reset link through Resend. The answer never says whether an account exists. Returns "fallback" when
 * Resend isn't set up, so the page uses Supabase's own email instead.
 */
export async function sendResetEmail(typed: string): Promise<"sent" | "fallback"> {
  if (!emailConfigured()) return "fallback";
  const email = typed.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return "sent";
  const now = Date.now();
  if (now - (lastSent.get(email) ?? 0) < 60_000) return "sent";
  lastSent.set(email, now);

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const { data, error } = await adminDb().auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo: `${proto}://${host}/reset-password` },
  });
  const link = data?.properties?.action_link;
  if (error || !link) return "sent"; // no such account: say nothing

  await sendEmail(email, resetPassword(link, siteUrl(`${proto}://${host}`)));
  return "sent";
}
