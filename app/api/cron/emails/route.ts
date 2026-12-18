import { timingSafeEqual } from "node:crypto";
import { adminDb } from "@/lib/admin/auth";
import { emailConfigured, sendBatch, siteUrl, unsubscribeUrl, type Outgoing } from "@/lib/email/resend";
import { practiceNudge } from "@/lib/email/templates";

/**
 * The daily "time to practise" email. The database's scheduler calls it once a day (scripts/setup-emails.mjs):
 *   POST /api/cron/emails          (17:00 Lagos)
 * Who gets one is decided in the database (email_audience): never someone who practised today, opted out, or got one in the last 3 days,
 * so most students get one a few times a week at most. EMAIL_DAILY_CAP (default 100) limits one run; Resend's free plan allows 100 a day.
 * Adding check=1 counts who would get one and sends nothing.
 */
type Student = { user_id: string; email: string; first_name: string | null; streak: number; target: number | null; days_away: number | null };

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("x-cron-secret") ?? "");
  const expected = Buffer.from(secret ?? "");
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) return Response.json({ error: "unauthorized" }, { status: 401 });

  const db = adminDb();
  const settings = await db.from("app_settings").select("emails_enabled").eq("id", 1).single();
  if (settings.error) return Response.json({ error: "couldn't read settings" }, { status: 500 });
  if (settings.data.emails_enabled === false) return Response.json({ paused: true });

  const cap = Math.min(Math.max(Number(process.env.EMAIL_DAILY_CAP) || 100, 1), 1000);
  const audience = await db.rpc("email_audience", { p_limit: cap });
  if (audience.error) return Response.json({ error: "couldn't read the audience" }, { status: 500 });
  const students = (audience.data ?? []) as Student[];

  if (new URL(request.url).searchParams.has("check")) return Response.json({ configured: emailConfigured(), wouldSend: students.length });
  if (!emailConfigured()) return Response.json({ error: "RESEND_API_KEY or RESEND_FROM is not set" }, { status: 500 });
  const base = siteUrl();
  if (!base) return Response.json({ error: "SITE_URL is not set" }, { status: 500 });

  let sent = 0;
  let failed = 0;
  for (let i = 0; i < students.length; i += 100) {
    const chunk = students.slice(i, i + 100);
    const list: Outgoing[] = chunk.map((s) => {
      const unsubscribe = unsubscribeUrl(s.user_id, base);
      return {
        to: s.email,
        unsubscribe,
        email: practiceNudge({ name: s.first_name, streak: s.streak, target: s.target, daysAway: s.days_away, practiseUrl: `${base}/practice`, unsubscribeUrl: unsubscribe }),
      };
    });
    if (await sendBatch(list)) {
      sent += chunk.length;
      await db.from("email_log").insert(chunk.map((s) => ({ user_id: s.user_id, kind: "practice" })));
    } else failed += chunk.length;
    if (i + 100 < students.length) await new Promise((r) => setTimeout(r, 700)); // Resend allows about two calls a second
  }
  return Response.json({ audience: students.length, sent, failed });
}
