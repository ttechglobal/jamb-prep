import { timingSafeEqual } from "node:crypto";
import * as webpush from "web-push";
import { adminDb } from "@/lib/admin/auth";

/**
 * The day's practice reminders. The database's scheduler calls this twice a day (scripts/setup-reminders.mjs):
 *   POST /api/cron/reminders?slot=morning   (14:00 Lagos; the first of the day)
 *   POST /api/cron/reminders?slot=evening   (18:00 Lagos)
 * The wording lives in the reminder_templates table and is edited from the admin page.
 * Adding check=1 counts who would get one and sends nothing.
 */
type Kind = "morning_goal" | "morning_plain" | "morning_countdown" | "evening_streak" | "evening_nudge";
type Template = { kind: Kind; title: string; body: string };
type Student = {
  sub_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  first_name: string;
  target: number | null;
  streak: number;
  practised_today: boolean;
};

const lagosDay = (d: Date) => new Date(d.getTime() + 3_600_000).toISOString().slice(0, 10); // Lagos is UTC+1 all year
/** For a streak that ends at midnight, at 2pm. Fixed wording: the hours in it follow from when it is sent. */
const STREAK_AT_TWO = { title: "10 hours left for your {streak}-day streak", body: "{name}, one Quick Five before midnight keeps it alive." };
const fill = (text: string, v: Record<string, string | number | null>) => text.replace(/\{(\w+)\}/g, (m, k) => String(v[k] ?? m));

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("x-cron-secret") ?? "");
  const expected = Buffer.from(secret ?? "");
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) return Response.json({ error: "unauthorized" }, { status: 401 });

  const query = new URL(request.url).searchParams;
  const slot = query.get("slot");
  if (slot !== "morning" && slot !== "evening") return Response.json({ error: "slot must be morning or evening" }, { status: 400 });

  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env;
  if (!pub || !priv || !subject) return Response.json({ error: "push keys are missing" }, { status: 500 });

  const db = adminDb();
  const [audience, templates, settings] = await Promise.all([
    db.rpc("reminder_audience"),
    db.from("reminder_templates").select("kind, title, body").eq("active", true).order("created_at"),
    db.from("app_settings").select("exam_date, reminders_enabled").eq("id", 1).single(),
  ]);
  if (audience.error || templates.error || settings.error) return Response.json({ error: "couldn't read data" }, { status: 500 });
  if (settings.data.reminders_enabled === false) return Response.json({ slot, paused: true });

  const today = lagosDay(new Date());
  const examDate = settings.data.exam_date as string | null;
  const days = examDate ? Math.round((Date.parse(examDate) - Date.parse(today)) / 86_400_000) : null;
  const countdownDay = days !== null && days >= 0 && days <= 60 && (days <= 14 || days % 7 === 0);

  // One wording per kind per day, rotating through the active ones.
  const pick = (kind: Kind) => {
    const list = (templates.data as Template[]).filter((t) => t.kind === kind);
    return list.length ? list[Math.floor(Date.parse(today) / 86_400_000) % list.length] : undefined;
  };
  const choose = (s: Student): Pick<Template, "title" | "body"> | undefined => {
    if (s.practised_today) return undefined; // never nag someone who already practised
    if (slot === "evening") {
      return (s.streak >= 2 ? pick("evening_streak") : undefined) ?? pick("evening_nudge");
    }
    if (s.streak >= 2) return STREAK_AT_TWO;
    return (countdownDay ? pick("morning_countdown") : undefined) ?? (s.target ? pick("morning_goal") : undefined) ?? pick("morning_plain");
  };

  const students = (audience.data ?? []) as Student[];
  const due = students.flatMap((s) => {
    const t = choose(s);
    return t ? [{ s, t }] : [];
  });
  if (query.has("check")) return Response.json({ slot, devices: students.length, wouldSend: due.length });

  webpush.setVapidDetails(subject, pub, priv);
  // A phone that is offline gets nothing late: the 2pm "hours left" lapses at 6pm, the 6pm one at midnight.
  const ttl = (slot === "morning" ? 4 : 6) * 3600;
  let sent = 0;
  let failed = 0;
  const gone: string[] = [];
  await Promise.all(
    due.map(async ({ s, t }) => {
      const vars = { name: s.first_name, target: s.target, streak: s.streak, days };
      const payload = JSON.stringify({ title: fill(t.title, vars), body: fill(t.body, vars), tag: slot, url: "/practice" });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: ttl });
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(s.sub_id); // the student removed the app or turned it off
        else failed++;
      }
    }),
  );

  if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
  const counts = { devices: students.length, sent, skipped: students.length - due.length, removed: gone.length, failed };
  await db.from("reminder_log").insert({ slot, ...counts });
  return Response.json({ slot, ...counts });
}
