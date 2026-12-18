import { adminDb } from "@/lib/admin/auth";
import { emailSecret } from "@/lib/email/resend";
import { validUnsubscribe } from "@/lib/email/tokens";

/** The one-tap unsubscribe that mail apps show beside a practice email (List-Unsubscribe-Post). */
export async function POST(request: Request) {
  const query = new URL(request.url).searchParams;
  const user = query.get("u") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(user) || !validUnsubscribe(user, query.get("t") ?? "", emailSecret())) return Response.json({ error: "invalid" }, { status: 400 });
  await adminDb().from("email_optouts").upsert({ user_id: user });
  return Response.json({ ok: true });
}
