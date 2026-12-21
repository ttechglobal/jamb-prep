import { createSign } from "node:crypto";

/**
 * Notifications to the phone app, through Firebase Cloud Messaging (HTTP v1). Needs FCM_SERVICE_ACCOUNT, the
 * service account key file's JSON. Without it nothing is sent to phones. Server only.
 */
export type PhoneMessage = { token: string; title: string; body: string };
export type PhoneResult = { sent: number; failed: number; gone: string[] };
type Account = { project_id: string; client_email: string; private_key: string };

function account(): Account | null {
  try {
    const a = JSON.parse(process.env.FCM_SERVICE_ACCOUNT ?? "") as Account;
    return a.project_id && a.client_email && a.private_key ? a : null;
  } catch {
    return null;
  }
}

export const phonePushReady = () => account() !== null;

const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

let cached: { token: string; until: number; email: string } | null = null;

/** Google's short-lived token for the service account, kept until shortly before it lapses. */
async function accessToken(a: Account): Promise<string> {
  if (cached && cached.email === a.client_email && cached.until > Date.now()) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: a.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(a.private_key, "base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  });
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!res.ok || !json.access_token) throw new Error("Firebase refused the service account");
  cached = { token: json.access_token, email: a.client_email, until: Date.now() + ((json.expires_in ?? 3600) - 120) * 1000 };
  return cached.token;
}

/** Sends each message. `gone` lists tokens whose app was removed, for the caller to delete. Never throws. */
export async function sendToPhones(messages: PhoneMessage[], ttlSeconds = 6 * 3600): Promise<PhoneResult> {
  const result: PhoneResult = { sent: 0, failed: 0, gone: [] };
  const a = account();
  if (!a || messages.length === 0) return result;
  let bearer: string;
  try {
    bearer = await accessToken(a);
  } catch {
    result.failed = messages.length;
    return result;
  }
  const url = `https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`;
  // A few at a time, so a large audience does not open thousands of connections at once.
  for (let i = 0; i < messages.length; i += 50) {
    await Promise.all(
      messages.slice(i, i + 50).map(async ({ token, title, body }) => {
        try {
          const res = await fetch(url, {
            method: "POST",
            headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
            body: JSON.stringify({ message: { token, notification: { title, body }, android: { priority: "HIGH", ttl: `${ttlSeconds}s` } } }),
          });
          if (res.ok) result.sent++;
          else if (res.status === 404 || (await res.text()).includes("UNREGISTERED")) result.gone.push(token);
          else result.failed++;
        } catch {
          result.failed++;
        }
      }),
    );
  }
  return result;
}
