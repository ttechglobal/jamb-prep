"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, MailCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { track, trackOnce } from "@/lib/analytics";
import { useAppState } from "@/lib/app-state";
import { normalisePhone, phoneToEmail } from "@/lib/auth/phone";
import { organisationPage, orgPath, savedOrg } from "@/lib/organisations/client";
import { inviterName, savedInvite } from "@/lib/partners/client";
import { cleanQuizCode } from "@/lib/quiz/client";
import { cleanReferralCode, clearReferral, referralOwner, savedReferral } from "@/lib/referral/client";
import { HOME_HREF } from "@/lib/path/flag";
import { FREE_DAYS } from "@/lib/premium";

type Mode = "login" | "register";

const COPY = {
  login: { title: "Welcome back", sub: "Sign in to continue practising.", cta: "Sign in" },
  register: {
    title: "Create your free account",
    sub: `Premium is free for your first ${FREE_DAYS} days. Your XP and streak are saved.`,
    cta: "Create account",
  },
} as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const { login, register } = useAppState();
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; phone?: string; password?: string; referral?: string; form?: string }>({});
  const copy = COPY[mode];

  const [inviter, setInviter] = useState<string | null>(null);
  // Typed by the student, or filled in from the ambassador's link they opened on this device.
  const [referral, setReferral] = useState("");
  useEffect(() => {
    const saved = mode === "register" ? savedReferral() : null;
    if (saved) queueMicrotask(() => setReferral(saved));
  }, [mode]);

  useEffect(() => {
    if (mode === "register") trackOnce("register_view");
  }, [mode]);

  // Someone who came from a mock result goes back to it, to see their answers.
  const [mock, setMock] = useState("");
  useEffect(() => {
    const code = cleanQuizCode(new URLSearchParams(window.location.search).get("mock") ?? "");
    queueMicrotask(() => setMock(code));
  }, []);
  const keepMock = mock ? `?mock=${mock}` : "";
  // The admin Mock page shows how far they get. A reason never holds what was typed.
  const countMock = (step: string, reason?: string) => {
    if (mock && mode === "register") void track("mock_signup", { code: mock, step, ...(reason ? { reason } : {}) });
  };

  // A friend who sent a link is named on the sign-up form, so it is clear what creating an account does.
  useEffect(() => {
    const code = mode === "register" ? savedInvite() : null;
    if (code) void inviterName(code).then(setInviter);
  }, [mode]);

  // Someone who came by an organisation's link is told which, on the way to joining it.
  const [organisation, setOrganisation] = useState<string | null>(null);
  useEffect(() => {
    const code = savedOrg();
    if (code) void organisationPage(code).then((page) => setOrganisation(page?.name ?? null), () => {});
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const typed = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const next: typeof errors = {};
    // Sign-up is by email. Accounts made earlier with a phone number still sign in with it, so sign-in takes either.
    const loginPhone = mode === "login" && !EMAIL_RE.test(typed) ? normalisePhone(typed) : null;
    const email = loginPhone ? phoneToEmail(loginPhone) : typed;
    if (!loginPhone && !EMAIL_RE.test(email)) {
      next.email = mode === "login" ? "Enter your email address or phone number." : "Enter a valid email address.";
    }
    // The phone number on sign-up is only for reaching the student. It is never required, but one typed must be real.
    const typedPhone = mode === "register" ? String(form.get("phone") ?? "").trim() : "";
    const phone = typedPhone ? normalisePhone(typedPhone) : null;
    if (typedPhone && !phone) next.phone = "Enter a Nigerian phone number, like 0801 234 5678, or clear the box.";
    if (password.length < 8) next.password = "Password must be at least 8 characters.";
    // The referral code is optional, but one that matches no one is almost certainly a typing slip.
    const typedReferral = referral.trim();
    const referralCode = mode === "register" && typedReferral ? cleanReferralCode(typedReferral) : null;
    if (mode === "register" && typedReferral && !referralCode) next.referral = "A referral code has 6 letters or numbers.";
    setErrors(next);
    countMock("tried");
    if (Object.keys(next).length) return countMock("failed", Object.values(next)[0]);

    setPending(true);
    try {
      if (referralCode && !(await referralOwner(referralCode))) {
        setErrors({ referral: "That referral code doesn't match anyone. Check it, or clear the box to continue without one." });
        countMock("failed", "Referral code matched no one");
        return;
      }
      if (mode === "login") {
        await login(email, password);
        if (mock) return router.push(`/quiz/${mock}`);
        const org = savedOrg();
        if (org) return router.push(orgPath(org));
        // The account gate sends students who haven't finished setup to onboarding.
        router.push(HOME_HREF);
      } else {
        const result = await register(email, password, referralCode, phone);
        clearReferral();
        void track("register_submitted");
        if (result === "confirm_email") {
          countMock("failed", "Waiting for the email link");
          setConfirmEmail(typed);
        } else {
          countMock("done");
          // Setup waits until they open the app.
          if (mock) return router.push(`/quiz/${mock}`);
          const org = savedOrg();
          router.push(org ? orgPath(org) : "/onboarding");
        }
      }
    } catch (err) {
      countMock("failed", err instanceof Error ? (typeof err.cause === "string" ? err.cause : err.message) : "unknown");
      setErrors({ form: err instanceof Error ? err.message : "That didn't work. Try again." });
    } finally {
      setPending(false);
    }
  }

  if (confirmEmail) {
    return (
      <div className="game-card p-6 text-center sm:p-7" role="status">
        <MailCheck className="mx-auto size-10 text-primary" aria-hidden />
        <h1 className="mt-3 text-2xl font-semibold">Check your email</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          We sent a link to {confirmEmail}. Open it to finish creating your account.
        </p>
      </div>
    );
  }

  return (
    <div className="game-card p-6 sm:p-7">
      <h1 className="text-2xl font-semibold">{copy.title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{mock && mode === "register" ? "Then see your mock answers. Your score stays saved to you." : copy.sub}</p>
      {inviter ? (
        <p className="mt-4 rounded-xl bg-sky-soft px-3.5 py-2.5 text-sm font-medium text-sky">
          {inviter} invited you to study together. Create your account and you will be study partners.
        </p>
      ) : null}

      {organisation ? (
        <p className="mt-4 rounded-xl bg-sky-soft px-3.5 py-2.5 text-sm font-medium text-sky">
          {mode === "register" ? "Create your account" : "Sign in"}, then join {organisation}.
        </p>
      ) : null}

      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">{mode === "login" ? "Email or phone number" : "Email"}</Label>
          <Input
            id="email"
            name="email"
            type={mode === "login" ? "text" : "email"}
            autoComplete={mode === "login" ? "username" : "email"}
            inputMode="email"
            autoCapitalize="none"
            className="h-12 text-base"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "email-error" : undefined}
          />
          {errors.email ? <p id="email-error" className="text-sm text-destructive">{errors.email}</p> : null}
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            {mode === "login" ? (
              <Link href="/forgot-password" className="-my-2 inline-block py-2 text-sm font-medium text-primary hover:underline">
                Forgot password?
              </Link>
            ) : null}
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            className="h-12 text-base"
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "password-error" : undefined}
          />
          {errors.password ? <p id="password-error" className="text-sm text-destructive">{errors.password}</p> : null}
        </div>
        {mode === "register" ? (
          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone number</Label>
            <Input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="0801 234 5678"
              className="h-12 text-base"
              aria-invalid={!!errors.phone}
              aria-describedby={errors.phone ? "phone-error" : undefined}
            />
            {errors.phone ? <p id="phone-error" className="text-sm text-destructive">{errors.phone}</p> : null}
          </div>
        ) : null}
        {mode === "register" ? (
          <div className="space-y-1.5">
            <Label htmlFor="referral">Referral code <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input
              id="referral"
              name="referral"
              value={referral}
              onChange={(e) => setReferral(e.target.value.toUpperCase())}
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={12}
              placeholder="From an ambassador"
              className="h-12 text-base uppercase"
              aria-invalid={!!errors.referral}
              aria-describedby={errors.referral ? "referral-error" : undefined}
            />
            {errors.referral ? <p id="referral-error" className="text-sm text-destructive">{errors.referral}</p> : null}
          </div>
        ) : null}
        {errors.form ? <p role="alert" className="text-sm text-destructive">{errors.form}</p> : null}
        <Button type="submit" size="xl" className="w-full" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {copy.cta}
        </Button>
      </form>

      {mode === "register" ? (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          See <Link href="/privacy" target="_blank" className="underline">how we use your information</Link>. Under 18? Ask a parent or guardian first.
        </p>
      ) : null}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        {mode === "login" ? (
          <>New here? <Link href={`/register${keepMock}`} className="font-semibold text-primary hover:underline">Create an account</Link></>
        ) : (
          <>Already have an account? <Link href={`/login${keepMock}`} className="font-semibold text-primary hover:underline">Sign in</Link></>
        )}
      </p>
    </div>
  );
}
