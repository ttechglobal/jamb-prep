"use server";

import { revalidatePath, updateTag } from "next/cache";
import * as webpush from "web-push";
import { isPhoneEmail } from "@/lib/auth/phone";
import { emailConfigured, sendEmail, siteUrl } from "@/lib/email/resend";
import { premiumOn, samples } from "@/lib/email/templates";
import { phonePushReady, sendToPhones } from "@/lib/push/fcm";
import { HOME_HREF } from "@/lib/path/flag";
import { adminDb, endAdminSession, isAdmin, startAdminSession, usingEnvPassword, verifyEnvPassword } from "@/lib/admin/auth";
import { ADMIN_TAG } from "@/lib/admin/data";
import { OPENS } from "@/lib/admin/notify";
import { readEnvPassword } from "@/lib/admin/env-password";
import type { AmbassadorPanel, PanelResult, UserPanel } from "@/lib/admin/types";

export interface FormState {
  error?: string;
  ok?: string;
}

const KINDS = ["morning_goal", "morning_plain", "morning_countdown", "evening_streak", "evening_nudge"];

export async function login(_: FormState, form: FormData): Promise<FormState> {
  // Phone keyboards often add a trailing space after a suggested word, and the saved password has none.
  const given = String(form.get("password") ?? "").trim();
  // A password in .env.local replaces the database one.
  if (usingEnvPassword() || readEnvPassword().problem) {
    const result = await verifyEnvPassword(given);
    if (result === "too_short") return { error: "ADMIN_PASSWORD in .env.local is shorter than 8 characters, so it can't be used." };
    if (result === "locked") return { error: "Too many wrong tries. Wait 15 minutes." };
    if (result !== "ok") return { error: "That password is not right." };
    await startAdminSession();
    revalidatePath("/admin", "layout");
    return {};
  }
  const { data, error } = await adminDb().rpc("admin_verify_password", { p_password: given });
  if (error) {
    return { error: error.message === "locked" ? "Too many wrong tries. Wait 15 minutes." : "Couldn't check the password. Try again." };
  }
  // Says which password was checked, so a missing ADMIN_PASSWORD on the server is obvious and not a mystery.
  if (data !== true) return { error: "That password is not right. This server has no ADMIN_PASSWORD set, so it checked the older password saved in the database." };
  await startAdminSession();
  revalidatePath("/admin", "layout");
  return {};
}

export async function logout() {
  await endAdminSession();
  revalidatePath("/admin", "layout");
}

/** Drops the kept copy of the admin numbers, so the page being looked at reads them again. */
export async function refreshAdmin() {
  if (!(await isAdmin())) return;
  updateTag(ADMIN_TAG);
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "Sign in again." };
  if (usingEnvPassword()) return { error: "The password is set in .env.local. Change it there, then restart the server." };
  const next = String(form.get("next") ?? "");
  if (next.length < 8) return { error: "Use at least 8 characters." };
  if (next !== String(form.get("confirm") ?? "")) return { error: "The two passwords don't match." };
  const { error } = await adminDb().rpc("admin_set_password", { p_new: next });
  if (error) return { error: "Couldn't change the password." };
  await endAdminSession(); // the old cookie is no longer valid anyway
  revalidatePath("/admin", "layout");
  return { ok: "Password changed. Sign in again." };
}

export async function setExamDate(_: FormState, form: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "Sign in again." };
  const raw = String(form.get("date") ?? "").trim();
  if (raw && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { error: "Pick a valid date." };
  const { error } = await adminDb().from("app_settings").update({ exam_date: raw || null }).eq("id", 1);
  if (error) return { error: "Couldn't save." };
  revalidatePath("/admin/notifications", "layout");
  return { ok: raw ? "Saved. Countdown messages switch on within 60 days of this date." : "Cleared. Countdown messages are off." };
}

export async function saveTemplate(_: FormState, form: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "Sign in again." };
  const id = String(form.get("id") ?? "");
  const kind = String(form.get("kind") ?? "");
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  if (!KINDS.includes(kind)) return { error: "Unknown message type." };
  if (!title || title.length > 60) return { error: "The title needs 1 to 60 characters." };
  if (!body || body.length > 160) return { error: "The message needs 1 to 160 characters." };
  const db = adminDb();
  const active = form.get("active") === "on";
  const { error } = id
    ? await db.from("reminder_templates").update({ title, body, active }).eq("id", id)
    : await db.from("reminder_templates").insert({ kind, title, body, active: true });
  if (error) return { error: "Couldn't save." };
  revalidatePath("/admin/notifications", "layout");
  return { ok: id ? "Saved." : "Added." };
}

export async function deleteTemplate(form: FormData) {
  if (!(await isAdmin())) return;
  await adminDb().from("reminder_templates").delete().eq("id", String(form.get("id") ?? ""));
  revalidatePath("/admin/notifications", "layout");
}

export async function setRemindersEnabled(form: FormData) {
  if (!(await isAdmin())) return;
  await adminDb().from("app_settings").update({ reminders_enabled: form.get("enabled") === "true" }).eq("id", 1);
  revalidatePath("/admin/notifications", "layout");
}

export async function setEmailsEnabled(form: FormData) {
  if (!(await isAdmin())) return;
  await adminDb().from("app_settings").update({ emails_enabled: form.get("enabled") === "true" }).eq("id", 1);
  revalidatePath("/admin/notifications", "layout");
}

interface Recipient {
  sub_id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  first_name: string;
  practised_today: boolean;
}

interface PhoneRecipient {
  token: string;
  user_id: string;
  first_name: string;
  practised_today: boolean;
}

/** Sends one notification right now to everyone, to those who haven't practised today, or to one student. */
export async function sendNow(_: FormState, form: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "Sign in again." };
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  const audience = String(form.get("audience") ?? "all");
  const student = String(form.get("student") ?? "");
  const url = OPENS.find((o) => o.href === form.get("url"))?.href ?? HOME_HREF;
  if (!title || title.length > 60) return { error: "The title needs 1 to 60 characters." };
  if (!body || body.length > 160) return { error: "The message needs 1 to 160 characters." };
  if (!["all", "not_practised", "one"].includes(audience)) return { error: "Choose who should get it." };
  if (audience === "one" && !student) return { error: "Choose a student." };

  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env;
  if (!pub || !priv || !subject) return { error: "Push keys are missing on the server." };
  webpush.setVapidDetails(subject, pub, priv);

  const db = adminDb();
  const [{ data, error }, apps] = await Promise.all([db.rpc("reminder_audience"), db.rpc("app_audience")]);
  if (error) return { error: "Couldn't load the students." };
  const wanted = (r: { user_id: string; practised_today: boolean }) =>
    audience === "one" ? r.user_id === student : audience === "not_practised" ? !r.practised_today : true;
  const targets = ((data ?? []) as Recipient[]).filter(wanted);
  // Phones with the app. Empty until Firebase is set up on the server.
  const phones = phonePushReady() ? ((apps.data ?? []) as PhoneRecipient[]).filter(wanted) : [];
  const devices = targets.length + phones.length;
  if (!devices) return { error: "Nobody matches that choice right now." };

  let sent = 0;
  let failed = 0;
  const gone: string[] = [];
  await Promise.all(
    targets.map(async (r) => {
      const payload = JSON.stringify({
        title: title.replaceAll("{name}", r.first_name),
        body: body.replaceAll("{name}", r.first_name),
        tag: "manual",
        url,
      });
      try {
        await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, payload, { TTL: 6 * 3600 });
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(r.sub_id);
        else failed++;
      }
    }),
  );
  if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
  const app = await sendToPhones(
    phones.map((r) => ({ token: r.token, title: title.replaceAll("{name}", r.first_name), body: body.replaceAll("{name}", r.first_name) })),
  );
  if (app.gone.length) await db.from("device_push_tokens").delete().in("token", app.gone);
  sent += app.sent;
  failed += app.failed;
  const removed = gone.length + app.gone.length;
  await db.from("reminder_log").insert({ slot: "manual", devices, sent, skipped: 0, removed, failed });
  revalidatePath("/admin/notifications", "layout");
  return { ok: `Sent to ${sent} of ${devices} devices.${removed ? ` ${removed} had removed the app and were cleared.` : ""}${failed ? ` ${failed} failed.` : ""}` };
}

const UUID = /^[0-9a-f-]{36}$/;
const SIGN_IN: { error: string } = { error: "Sign in again." };

export interface Found {
  id: string;
  name: string | null;
  email: string | null;
}

/** Up to 12 students whose name, email or phone number holds what was typed. */
export async function findStudents(query: string): Promise<PanelResult<Found[]>> {
  if (!(await isAdmin())) return SIGN_IN;
  const { data, error } = await adminDb().rpc("admin_find_student", { p_query: String(query).slice(0, 60) });
  if (error) return { error: "Couldn't search. Try again." };
  return { data: data as Found[] };
}

async function userPanel(id: string): Promise<PanelResult<UserPanel>> {
  const { data, error } = await adminDb().rpc("admin_user_panel", { p_user: id });
  if (error || !data) return { error: "Couldn't load this student." };
  return { data: data as UserPanel };
}

/** One call for everything about a student, made only when their panel is opened. */
export async function loadUserPanel(id: string): Promise<PanelResult<UserPanel>> {
  if (!(await isAdmin())) return SIGN_IN;
  if (!UUID.test(id)) return { error: "Unknown student." };
  return userPanel(id);
}

/**
 * Marks a student as Premium after they paid over WhatsApp. It records the payment (which counts toward their
 * ambassador's 20%) and moves their end date 2 or 6 months on; paying again before it ends adds to it.
 */
export async function grantPremium(id: string, naira: number, months: 2 | 6): Promise<PanelResult<UserPanel>> {
  if (!(await isAdmin())) return SIGN_IN;
  if (!UUID.test(id) || !Number.isFinite(naira) || naira <= 0 || naira > 1_000_000 || (months !== 2 && months !== 6)) return { error: "Enter a valid amount." };
  const { error } = await adminDb().rpc("admin_grant_premium", { p_user: id, p_amount_kobo: Math.round(naira * 100), p_months: months });
  if (error) return { error: "Couldn't save. Try again." };
  await emailPremiumOn(id);
  updateTag(ADMIN_TAG);
  return userPanel(id);
}

/** Tells a student their payment was confirmed. Phone sign-ins have no inbox and get nothing; a failed send never undoes the upgrade. */
async function emailPremiumOn(id: string) {
  try {
    const db = adminDb();
    const [{ data: account }, { data: profile }] = await Promise.all([
      db.auth.admin.getUserById(id),
      db.from("profiles").select("display_name, premium_until").eq("id", id).maybeSingle(),
    ]);
    const email = account.user?.email;
    if (!email || isPhoneEmail(email) || !profile?.premium_until) return;
    const until = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", dateStyle: "long" }).format(new Date(profile.premium_until));
    const { headers } = await import("next/headers");
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const base = siteUrl(`${h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https")}://${host}`);
    await sendEmail(email, premiumOn(profile.display_name?.split(" ")[0] ?? null, until, base));
  } catch {}
}

/** Ends Premium for a mistaken upgrade. The payment stays on record. */
export async function revokePremium(id: string): Promise<PanelResult<UserPanel>> {
  if (!(await isAdmin())) return SIGN_IN;
  if (!UUID.test(id)) return { error: "Unknown student." };
  const { error } = await adminDb().rpc("admin_revoke_premium", { p_user: id });
  if (error) return { error: "Couldn't save. Try again." };
  updateTag(ADMIN_TAG);
  return userPanel(id);
}

async function ambassadorPanel(id: string): Promise<PanelResult<AmbassadorPanel>> {
  const { data, error } = await adminDb().rpc("admin_ambassador_detail", { p_id: id });
  if (error || !data) return { error: "Couldn't load this ambassador." };
  return { data: data as AmbassadorPanel };
}

export async function loadAmbassadorPanel(id: string): Promise<PanelResult<AmbassadorPanel>> {
  if (!(await isAdmin())) return SIGN_IN;
  if (!UUID.test(id)) return { error: "Unknown ambassador." };
  return ambassadorPanel(id);
}

/** The ambassador asked for their balance and it has now been sent. Shows as collected on their dashboard. */
export async function payPayout(ambassadorId: string, requestId: string): Promise<PanelResult<AmbassadorPanel>> {
  if (!(await isAdmin())) return SIGN_IN;
  if (!UUID.test(ambassadorId) || !UUID.test(requestId)) return { error: "Unknown request." };
  const { error } = await adminDb().rpc("admin_pay_payout", { p_request: requestId });
  if (error) return { error: "Couldn't save. Try again." };
  updateTag(ADMIN_TAG);
  return ambassadorPanel(ambassadorId);
}

/** Marks an ambassador's request as paid from the Money page. */
export async function settlePayout(form: FormData) {
  if (!(await isAdmin())) return;
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return;
  const { error } = await adminDb().rpc("admin_pay_payout", { p_request: id });
  if (error) throw new Error("Couldn't save. Try again.");
  updateTag(ADMIN_TAG);
}

/** A payout made without a request. It can't be more than the balance, or sit beside an open request. */
export async function recordPayout(ambassadorId: string, naira: number): Promise<PanelResult<AmbassadorPanel>> {
  if (!(await isAdmin())) return SIGN_IN;
  if (!UUID.test(ambassadorId) || !Number.isFinite(naira) || naira <= 0 || naira > 1_000_000) return { error: "Enter a valid amount." };
  const { error } = await adminDb().rpc("admin_record_payout", { p_ambassador: ambassadorId, p_amount_kobo: Math.round(naira * 100) });
  if (error) {
    const why = error.message;
    return { error: why === "exceeds_balance" ? "That is more than the balance." : why === "has_open_request" ? "There is an open request. Mark that one as paid instead." : "Couldn't save. Try again." };
  }
  updateTag(ADMIN_TAG);
  return ambassadorPanel(ambassadorId);
}

/** A student's report, once looked at: the question was put right, or it was fine all along. */
export async function closeReport(form: FormData) {
  if (!(await isAdmin())) return;
  // Every open report on the same question closes together.
  const ids = form.getAll("id").map(String).filter((id) => UUID.test(id));
  const status = form.get("status") === "dismissed" ? "dismissed" : "resolved";
  if (!ids.length) return;
  const { error } = await adminDb().from("question_reports").update({ status }).in("id", ids);
  if (error) throw new Error("Couldn't close the report. Try again.");
  updateTag(ADMIN_TAG);
}

/** The owner looked at a doubtful answer key and it is right, so it is not asked about again. */
export async function keyIsRight(form: FormData) {
  if (!(await isAdmin())) return;
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return;
  const { error } = await adminDb().from("checked_keys").upsert({ question_id: id, checked_at: new Date().toISOString() });
  if (error) throw new Error("Couldn't save. Try again.");
  updateTag(ADMIN_TAG);
}

/** Settles a reward request after the airtime or data was sent by hand, or turns it down and returns the points. */
export async function resolveReward(form: FormData) {
  if (!(await isAdmin())) return;
  const id = String(form.get("id") ?? "");
  const status = form.get("status") === "rejected" ? "rejected" : "paid";
  if (!UUID.test(id)) return;
  const { error } = await adminDb().rpc("admin_resolve_redemption", { p_id: id, p_status: status });
  if (error) throw new Error("Couldn't save. Try again.");
  updateTag(ADMIN_TAG);
}

/** Gives a school's computers the full question bank, or takes it back. Until then they hold the free set. */
export async function approveSchool(form: FormData) {
  if (!(await isAdmin())) return;
  const id = String(form.get("school") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  const { error } = await adminDb().rpc("admin_approve_school", { p_school: id, p_approved: form.get("approve") === "yes" });
  if (error) throw new Error("Couldn't change the approval. Try again.");
  updateTag(ADMIN_TAG);
  revalidatePath("/admin/schools", "layout");
}

/**
 * Makes a one-time link that opens the "choose a new password" page for a student's account, without sending any
 * email. The owner checks it is really the student first, then sends the link on WhatsApp. It works for phone
 * accounts too, because their stand-in address is only ever used as a name here.
 */
export async function createResetLink(requestId: string): Promise<{ error?: string; link?: string }> {
  if (!(await isAdmin())) return { error: "Sign in again." };
  const db = adminDb();
  const { data: request } = await db.from("password_reset_requests").select("login").eq("id", requestId).maybeSingle();
  if (!request) return { error: "That request no longer exists." };

  const { headers } = await import("next/headers");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const { data, error } = await db.auth.admin.generateLink({
    type: "recovery",
    email: request.login,
    options: { redirectTo: `${proto}://${host}/reset-password` },
  });
  if (error || !data.properties?.action_link) {
    return { error: "No account was found with that phone number or email. Ask the student to check it, or to register." };
  }
  return { link: data.properties.action_link };
}

export async function finishResetRequest(form: FormData) {
  if (!(await isAdmin())) return;
  await adminDb()
    .from("password_reset_requests")
    .update({ status: "done", handled_at: new Date().toISOString() })
    .eq("id", String(form.get("id") ?? ""));
  updateTag(ADMIN_TAG);
  revalidatePath("/admin/password-resets");
}

/** Sends one of the sample emails to an address the owner types, to see it in a real inbox. Marked [Test] and never sent to students. */
export async function sendTestEmail(name: string, to: string): Promise<{ error?: string; ok?: string }> {
  if (!(await isAdmin())) return { error: "Sign in again." };
  const address = to.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return { error: "Enter a valid email address." };
  if (!emailConfigured()) return { error: "Email isn't set up yet: RESEND_API_KEY and RESEND_FROM are missing." };
  const { headers } = await import("next/headers");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const site = siteUrl(`${h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https")}://${host}`);
  const sample = samples(site).find((s) => s.name === name);
  if (!sample) return { error: "Unknown email." };
  const sent = await sendEmail(address, { ...sample.email, subject: `[Test] ${sample.email.subject}` });
  return sent ? { ok: `Sent to ${address}. Check your inbox and spam.` } : { error: "Resend refused it. Check the key, and that RESEND_FROM is on a verified domain." };
}
