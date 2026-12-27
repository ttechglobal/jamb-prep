"use client";

import Link from "next/link";
import { Loader2, MailCheck, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalisePhone, resetLink } from "@/lib/auth/phone";
import { WHATSAPP } from "@/lib/premium";
import { supabase } from "@/lib/supabase/client";
import { requestPasswordHelp, sendResetEmail } from "./actions";

type Step =
  | { name: "start" }
  | { name: "emailed" }
  // A phone number has no inbox, so the owner helps. `login` is what they typed on the first step.
  | { name: "help"; login: string }
  // A phone number is recorded for Password help, then offered a WhatsApp chat with the message already typed.
  | { name: "whatsapp"; phone: string }
  | { name: "asked" };

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>({ name: "start" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="game-card p-6 sm:p-7">
      {step.name === "emailed" ? (
        <div className="text-center" role="status">
          <MailCheck className="mx-auto size-10 text-primary" aria-hidden />
          <h1 className="mt-3 text-2xl font-semibold">Check your email</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            If an account exists for that address, we&apos;ve sent a link to reset your password.
          </p>
          <button
            type="button"
            onClick={() => setStep({ name: "help", login: "" })}
            className="mt-4 text-sm font-medium text-primary hover:underline"
          >
            Nothing arrived? Ask us for help
          </button>
        </div>
      ) : step.name === "whatsapp" ? (
        <div className="text-center" role="status">
          <MessageCircle className="mx-auto size-10 text-primary" aria-hidden />
          <h1 className="mt-3 text-2xl font-semibold">Message us on WhatsApp</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            A phone number can&apos;t get an email link, so we check it&apos;s you on WhatsApp and send you a reset link there. Tap the button, then send the message that opens.
          </p>
          <a
            href={resetLink(step.phone, WHATSAPP)}
            target="_blank"
            rel="noopener"
            className={buttonVariants({ size: "xl", className: "mt-5 w-full" })}
          >
            <MessageCircle aria-hidden /> Message us on WhatsApp
          </a>
          <button
            type="button"
            onClick={() => setStep({ name: "help", login: step.phone })}
            className="mt-3 text-sm font-medium text-primary hover:underline"
          >
            Should we reach you on a different number?
          </button>
        </div>
      ) : step.name === "asked" ? (
        <div className="text-center" role="status">
          <MessageCircle className="mx-auto size-10 text-primary" aria-hidden />
          <h1 className="mt-3 text-2xl font-semibold">Request sent</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            We&apos;ll check it&apos;s you, then send a reset link to the number you gave. Your account and premium stay safe.
          </p>
        </div>
      ) : step.name === "help" ? (
        <>
          <h1 className="text-2xl font-semibold">Ask us to reset it</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            We&apos;ll contact you on WhatsApp or by call to check it&apos;s you, then send a link to choose a new password.
          </p>
          <form
            noValidate
            className="mt-6 space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              setPending(true);
              const result = await requestPasswordHelp(String(form.get("login") ?? ""), String(form.get("contact") ?? ""));
              setPending(false);
              if (result.error) return setError(result.error);
              setStep({ name: "asked" });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="login">Phone number or email you signed up with</Label>
              <Input id="login" name="login" type="text" inputMode="email" defaultValue={step.login} autoComplete="username" className="h-12 text-base" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact">Number we can reach you on</Label>
              <Input
                id="contact"
                name="contact"
                type="tel"
                inputMode="tel"
                defaultValue={normalisePhone(step.login) ? step.login : ""}
                placeholder="0801 234 5678"
                autoComplete="tel"
                className="h-12 text-base"
              />
            </div>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            <Button type="submit" size="xl" className="w-full" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Send request
            </Button>
          </form>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-semibold">Reset your password</h1>
          <p className="mt-1 text-sm text-muted-foreground">Enter your email or phone number.</p>
          <form
            noValidate
            className="mt-6 space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const typed = String(new FormData(e.currentTarget).get("email") ?? "").trim();
              if (!typed) return setError("Enter your email or phone number.");
              setError(null);
              // A phone number has no inbox, so those go to the owner instead of an email.
              const number = normalisePhone(typed);
              if (number) {
                // Saved first, so it shows under Password help even if the WhatsApp message is never sent.
                // If saving fails they still get the WhatsApp button.
                setPending(true);
                await requestPasswordHelp(number, number).catch(() => {});
                setPending(false);
                return setStep({ name: "whatsapp", phone: number });
              }
              setPending(true);
              // Always shows the same message, so this page can't reveal who has an account.
              if ((await sendResetEmail(typed)) === "fallback") {
                await supabase().auth.resetPasswordForEmail(typed, { redirectTo: `${window.location.origin}/reset-password` });
              }
              setPending(false);
              setStep({ name: "emailed" });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="email">Email or phone number</Label>
              <Input id="email" name="email" type="text" inputMode="email" autoComplete="username" className="h-12 text-base" aria-invalid={!!error} />
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            </div>
            <Button type="submit" size="xl" className="w-full" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Continue
            </Button>
          </form>
        </>
      )}
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="font-semibold text-primary hover:underline">Back to sign in</Link>
      </p>
    </div>
  );
}
