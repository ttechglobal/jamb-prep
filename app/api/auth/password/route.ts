import { requestPasswordHelp, sendResetEmail } from "@/app/(auth)/forgot-password/actions";
import { adminDb } from "@/lib/admin/auth";
import { normalisePhone } from "@/lib/auth/phone";
import { siteUrl } from "@/lib/email/resend";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Forgot password for the mobile app, which can't call the page's server actions. It does what the page does:
 * `{ login }` emails a reset link to an address, or records a phone number under Password help; with `contact`
 * it asks for help at that number. Like the page, it never says whether an account exists.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { login?: unknown; contact?: unknown } | null;
  const login = String(body?.login ?? "").trim().slice(0, 200);
  const contact = String(body?.contact ?? "").trim().slice(0, 40);

  if (contact || normalisePhone(login)) {
    const result = await requestPasswordHelp(login, contact || login);
    return Response.json(result, { status: result.error ? 400 : 200 });
  }
  if (!EMAIL_RE.test(login)) return Response.json({ error: "Enter your email or phone number." }, { status: 400 });

  if ((await sendResetEmail(login)) === "fallback") {
    await adminDb().auth.resetPasswordForEmail(login, { redirectTo: `${siteUrl(new URL(request.url).origin)}/reset-password` });
  }
  return Response.json({ ok: true });
}
