import * as webpush from "web-push";
import { adminDb } from "@/lib/admin/auth";
import { phonePushReady, sendToPhones } from "@/lib/push/fcm";

export type PushPayload = { title: string; body: string; url: string; tag: string };

/**
 * Sends a push to every device the given students have turned reminders on for: browsers, and phones with the
 * app unless `phones` is false (the app sets its own study-time reminders). Devices that no longer exist are
 * cleaned up. It never throws, so a failed push cannot fail the thing that asked for it.
 * Returns how many pushes went out.
 */
export async function sendPush(userIds: string[], payload: PushPayload, { phones = true } = {}): Promise<number> {
  if (userIds.length === 0) return 0;
  const [web, phone] = await Promise.all([sendToBrowsers(userIds, payload), phones ? sendToStudentPhones(userIds, payload) : 0]);
  return web + phone;
}

async function sendToStudentPhones(userIds: string[], payload: PushPayload): Promise<number> {
  if (!phonePushReady()) return 0;
  try {
    const admin = adminDb();
    const { data } = await admin.from("device_push_tokens").select("token").in("user_id", userIds);
    const { sent, gone } = await sendToPhones((data ?? []).map((d) => ({ token: d.token as string, title: payload.title, body: payload.body })));
    if (gone.length) await admin.from("device_push_tokens").delete().in("token", gone);
    return sent;
  } catch {
    return 0;
  }
}

async function sendToBrowsers(userIds: string[], payload: PushPayload): Promise<number> {
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env;
  if (!pub || !priv || !subject) return 0;
  try {
    webpush.setVapidDetails(subject, pub, priv);
    const admin = adminDb();
    const { data } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").in("user_id", userIds);
    const gone: string[] = [];
    let sent = 0;
    await Promise.all(
      (data ?? []).map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 6 * 3600 });
          sent++;
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(s.id);
        }
      }),
    );
    if (gone.length) await admin.from("push_subscriptions").delete().in("id", gone);
    return sent;
  } catch {
    return 0;
  }
}