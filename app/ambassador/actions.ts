"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/admin/auth";
import { headers } from "next/headers";
import { sendEmail, siteUrl } from "@/lib/email/resend";
import { welcomeAmbassador } from "@/lib/email/templates";
import { MIN_PAYOUT_NAIRA } from "@/lib/premium";
import { currentAmbassador, endAmbassadorSession, startAmbassadorSession } from "@/lib/ambassador/auth";

export interface AmbassadorFormState {
  error?: string;
}

export async function ambassadorSignup(_: AmbassadorFormState, form: FormData): Promise<AmbassadorFormState> {
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (name.length < 2 || name.length > 60) return { error: "Enter your name, 2 to 60 letters." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };

  const { data, error } = await adminDb().rpc("ambassador_signup", { p_name: name, p_email: email, p_password: password });
  if (error || typeof data !== "string") {
    return { error: error?.message === "email_taken" ? "That email already has an ambassador account. Sign in instead." : "Couldn't create your account. Try again." };
  }
  await startAmbassadorSession(data);
  // The welcome email is a courtesy: if it can't be sent, the ambassador still has their account and sees the link on screen.
  const code = await adminDb().from("ambassadors").select("code").eq("id", data).maybeSingle();
  if (code.data) {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const base = siteUrl(`${h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https")}://${host}`);
    await sendEmail(email, welcomeAmbassador(name.split(" ")[0], `${base}/r/${code.data.code}`, code.data.code, `${base}/ambassador`));
  }
  redirect("/ambassador");
}

export async function ambassadorLogin(_: AmbassadorFormState, form: FormData): Promise<AmbassadorFormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  const { data, error } = await adminDb().rpc("ambassador_login", { p_email: email, p_password: password });
  if (error) return { error: error.message === "locked" ? "Too many wrong tries. Wait 15 minutes." : "Couldn't sign you in. Try again." };
  if (typeof data !== "string") return { error: "That email and password don't match." };
  await startAmbassadorSession(data);
  redirect("/ambassador");
}

export async function ambassadorLogout() {
  await endAmbassadorSession();
  redirect("/ambassador");
}

/** Asks to be paid the whole available balance. The admin pays by hand and marks it paid, and it then shows as collected. */
export async function requestPayout(): Promise<AmbassadorFormState> {
  const me = await currentAmbassador();
  if (!me) return { error: "Sign in again." };
  const { error } = await adminDb().rpc("ambassador_request_payout", { p_id: me.id });
  if (error) {
    const why = error.message;
    return { error: why === "already_requested" ? "You already have a request waiting." : why === "below_minimum" ? `You can request once your balance reaches ₦${MIN_PAYOUT_NAIRA.toLocaleString("en-NG")}.` : "Couldn't send the request. Try again." };
  }
  revalidatePath("/ambassador");
  return {};
}
