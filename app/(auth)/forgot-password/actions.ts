"use server";

import { adminDb } from "@/lib/admin/auth";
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
