import { createClient } from "@supabase/supabase-js";
import { HOME_HREF } from "@/lib/path/flag";
import { sendPush } from "@/lib/push/send";

/**
 * The partner actions that end in a push notification. The database function does the real work as
 * the signed-in student (so every rule is enforced there); this route then tells the other person.
 * It never trusts the browser for who the message is for: the database function names the recipient.
 */

type Action =
  | { action: "request"; code: string }
  | { action: "accept_invite"; code: string }
  | { action: "respond"; id: string; accept: boolean }
  | { action: "nudge"; id: string }
  | { action: "practised" };

type Outcome = { to: string | string[] | null; from: string | null; status?: string };

const PUSH = {
  request: (from: string) => ({ title: `${from} wants to study with you`, body: "Open JAMBprep to accept.", url: "/partners", tag: "partner-request" }),
  joined: (from: string) => ({ title: `${from} is now your study partner`, body: "Keep each other going.", url: HOME_HREF, tag: "partner-joined" }),
  nudge: (from: string) => ({ title: `${from} nudged you`, body: "Time to practise. Five questions is enough.", url: HOME_HREF, tag: "partner-nudge" }),
  practised: (from: string) => ({ title: `${from} has practised today`, body: "Your turn.", url: HOME_HREF, tag: "partner-practised" }),
};

export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "unauthorized" }, { status: 401 });

  let body: Action;
  try {
    body = (await request.json()) as Action;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  // Acts as the student: the database sees their id and applies its own rules.
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let result;
  switch (body.action) {
    case "request":
      result = await db.rpc("request_partner", { p_code: String(body.code ?? "") });
      break;
    case "accept_invite":
      result = await db.rpc("accept_invite", { p_code: String(body.code ?? "") });
      break;
    case "respond":
      result = await db.rpc("respond_partner", { p_id: String(body.id ?? ""), p_accept: body.accept === true });
      break;
    case "nudge":
      result = await db.rpc("send_nudge", { p_partnership: String(body.id ?? "") });
      break;
    case "practised":
      result = await db.rpc("notify_practised");
      break;
    default:
      return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  if (result.error) {
    const code = result.error.message;
    const known = ["invalid_code", "own_code", "already_partners", "too_many_partners", "not_found", "already_practised", "already_nudged", "account_required"];
    return Response.json({ error: known.includes(code) ? code : "failed" }, { status: known.includes(code) ? 400 : 500 });
  }

  const out = result.data as Outcome;
  const recipients = (Array.isArray(out.to) ? out.to : out.to ? [out.to] : []).filter(Boolean);
  if (recipients.length > 0 && out.from) {
    const kind =
      body.action === "request" ? (out.status === "active" ? "joined" : "request")
      : body.action === "accept_invite" || body.action === "respond" ? "joined"
      : body.action === "nudge" ? "nudge"
      : "practised";
    // Awaited so the push is sent before the function ends, but never allowed to fail the request.
    await sendPush(recipients, PUSH[kind](out.from));
  }

  return Response.json({ ok: true, status: out.status ?? null });
}
