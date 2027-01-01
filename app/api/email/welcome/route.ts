import { createClient } from "@supabase/supabase-js";
import { adminDb } from "@/lib/admin/auth";
import { isPhoneEmail } from "@/lib/auth/phone";
import { emailConfigured, sendEmail, siteUrl } from "@/lib/email/resend";
import { welcomeStudent } from "@/lib/email/templates";
import { onFreeDays } from "@/lib/premium";
import { freeDaysEnd } from "@/lib/premium-dates";

/**
 * Sends the welcome email once, when a student finishes setting up. The browser only says "I'm done": who the student
 * is comes from their sign-in token, and the address is the one on their account, never one the browser sends.
 */
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!emailConfigured()) return Response.json({ sent: false });

  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data } = await anon.auth.getUser(token);
  const user = data.user;
  if (!user?.email || user.is_anonymous || isPhoneEmail(user.email)) return Response.json({ sent: false });

  const db = adminDb();
  // The log's one-welcome-per-student rule is what makes this safe to call twice.
  const claim = await db.from("email_log").insert({ user_id: user.id, kind: "welcome" });
  if (claim.error) return Response.json({ sent: false });

  const { data: profile } = await db.from("profiles").select("display_name, premium_until, trial_until").eq("id", user.id).maybeSingle();
  const base = siteUrl(new URL(request.url).origin);
  const ok = await sendEmail(user.email, welcomeStudent(profile?.display_name?.split(" ")[0] ?? null, base, onFreeDays(profile?.premium_until, profile?.trial_until) ? freeDaysEnd(profile!.premium_until) : undefined));
  if (!ok) await db.from("email_log").delete().eq("user_id", user.id).eq("kind", "welcome"); // let a later try send it
  return Response.json({ sent: ok });
}
