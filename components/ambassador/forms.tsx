"use client";

import Link from "next/link";
import { Check, Copy, Loader2, Share2 } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { ambassadorForgot, ambassadorLogin, ambassadorReset, ambassadorSignup, requestPayout, type AmbassadorFormState } from "@/app/ambassador/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MIN_PAYOUT_NAIRA } from "@/lib/premium";
import { cn } from "@/lib/utils";

const none: AmbassadorFormState = {};

function Field({ id, label, ...props }: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} required className="h-12 text-base" {...props} />
    </div>
  );
}

export function AmbassadorLoginForm({ notice }: { notice?: string }) {
  const [state, action, pending] = useActionState(ambassadorLogin, none);
  return (
    <form action={action} className="game-card space-y-4 p-6 sm:p-7">
      <div>
        <h1 className="text-2xl font-semibold">Ambassador sign in</h1>
        <p className="mt-1 text-sm text-muted-foreground">See your link, your sign-ups and what you have earned.</p>
      </div>
      {notice ? <p role="status" className="rounded-xl bg-success-soft px-3.5 py-2.5 text-sm font-medium text-success">{notice}</p> : null}
      <Field id="email" label="Email" type="email" autoComplete="email" autoFocus />
      <Field id="password" label="Password" type="password" autoComplete="current-password" />
      <p className="-mt-2 text-right text-sm">
        <Link href="/ambassador/forgot" className="font-medium text-primary hover:underline">Forgot password?</Link>
      </p>
      {state.error ? <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p> : null}
      <Button type="submit" size="xl" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        Sign in
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        New here? <Link href="/ambassador/signup" className="font-semibold text-primary hover:underline">Become an ambassador</Link>
      </p>
    </form>
  );
}

export function AmbassadorSignupForm() {
  const [state, action, pending] = useActionState(ambassadorSignup, none);
  return (
    <form action={action} className="game-card space-y-4 p-6 sm:p-7">
      <div>
        <h1 className="text-2xl font-semibold">Become an ambassador</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Share JAMB Prep with students and earn 20% of what each student you bring in pays.
        </p>
      </div>
      <Field id="name" label="Your name" autoComplete="name" autoFocus maxLength={60} />
      <Field id="email" label="Email" type="email" autoComplete="email" />
      <Field id="password" label="Password" type="password" autoComplete="new-password" minLength={8} />
      {state.error ? <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p> : null}
      <Button type="submit" size="xl" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        Create ambassador account
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Already an ambassador? <Link href="/ambassador" className="font-semibold text-primary hover:underline">Sign in</Link>
      </p>
    </form>
  );
}

/** The link and code, ready to copy or send on WhatsApp. The address is read in the browser so it is always the live one. */
export function ShareCard({ code }: { code: string }) {
  const [copied, setCopied] = useState<"link" | "code" | null>(null);
  // The address is read in the browser, so it is always the live one (local, preview or production).
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    queueMicrotask(() => setOrigin(window.location.origin));
  }, []);
  const link = `${origin}/r/${code}`;

  async function copy(what: "link" | "code") {
    try {
      await navigator.clipboard.writeText(what === "link" ? link : code);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard blocked: the text is on screen to select by hand.
    }
  }

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`Prepare for JAMB with free practice questions, timed drills and CBT mocks on JAMB Prep. Create your account here: ${link}`)}`;

  return (
    <section className="game-card space-y-4 p-5" aria-label="Your referral link">
      <div>
        <p className="text-sm font-semibold text-muted-foreground">Your referral code</p>
        <div className="mt-1 flex items-center gap-3">
          <p className="font-display text-4xl font-semibold tracking-[0.12em]">{code}</p>
          <Button type="button" variant="outline" size="lg" onClick={() => copy("code")}>
            {copied === "code" ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied === "code" ? "Copied" : "Copy code"}
          </Button>
        </div>
      </div>
      <div>
        <p className="text-sm font-semibold text-muted-foreground">Your referral link</p>
        <p className="mt-1 break-all rounded-xl bg-muted px-3 py-2.5 text-sm font-medium">
          {origin ? link : `/r/${code}`}
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="button" size="xl" onClick={() => copy("link")} className="sm:flex-1">
          {copied === "link" ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied === "link" ? "Link copied" : "Copy link"}
        </Button>
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ size: "xl", variant: "outline" }), "sm:flex-1")}
        >
          <Share2 aria-hidden />
          Share on WhatsApp
        </a>
      </div>
    </section>
  );
}


/** What has been earned, what has been collected, and the button to ask for the rest. */
export function PayoutCard({
  earned,
  paidOut,
  available,
  availableKobo,
  requested,
  history,
}: {
  earned: string;
  paidOut: string;
  available: string;
  availableKobo: number;
  requested: string | null;
  history: { amount: string; status: "requested" | "paid"; when: string }[];
}) {
  const [state, action, pending] = useActionState(async () => requestPayout(), {} as AmbassadorFormState);
  return (
    <section className="game-card space-y-3 p-5" aria-labelledby="payout">
      <h2 id="payout" className="text-lg font-semibold">
        Your commission
      </h2>
      <dl className="grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-muted-foreground">Earned</dt>
          <dd className="font-display text-xl font-semibold">{earned}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Collected</dt>
          <dd className="font-display text-xl font-semibold">{paidOut}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Available</dt>
          <dd className="font-display text-xl font-semibold text-primary">{available}</dd>
        </div>
      </dl>
      {requested ? (
        <p className="rounded-xl bg-gold-soft px-3 py-2.5 text-sm font-medium text-gold-ink">You asked for {requested}. We will pay it and it will show here as collected.</p>
      ) : (
        <form action={action}>
          <Button type="submit" size="xl" className="w-full" disabled={pending || availableKobo < MIN_PAYOUT_NAIRA * 100}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Request payout
          </Button>
          {state.error ? (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {state.error}
            </p>
          ) : null}
          {availableKobo < MIN_PAYOUT_NAIRA * 100 ? (
            <p className="mt-2 text-xs text-muted-foreground">You can request a payout once your balance reaches ₦{MIN_PAYOUT_NAIRA.toLocaleString("en-NG")}. It grows when students you brought in subscribe.</p>
          ) : null}
        </form>
      )}
      {history.length ? (
        <ul className="divide-y text-sm">
          {history.map((h, i) => (
            <li key={i} className="flex items-center justify-between gap-3 py-2">
              <span className="text-muted-foreground">{h.status === "paid" ? `Collected ${h.when}` : `Requested ${h.when}`}</span>
              <span className="font-semibold">{h.amount}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function AmbassadorForgotForm() {
  const [state, action, pending] = useActionState(ambassadorForgot, {} as AmbassadorFormState & { sent?: boolean });
  if (state.sent) {
    return (
      <div className="game-card p-6 text-center sm:p-7" role="status">
        <h1 className="text-2xl font-semibold">Check your email</h1>
        <p className="mt-1 text-sm text-muted-foreground">If that email has an ambassador account, we&apos;ve sent a link to choose a new password. It runs out in an hour.</p>
        <Link href="/ambassador" className="mt-6 inline-block text-sm font-semibold text-primary hover:underline">Back to sign in</Link>
      </div>
    );
  }
  return (
    <form action={action} className="game-card space-y-4 p-6 sm:p-7">
      <div>
        <h1 className="text-2xl font-semibold">Reset your password</h1>
        <p className="mt-1 text-sm text-muted-foreground">We&apos;ll email you a link to choose a new one.</p>
      </div>
      <Field id="email" label="Email" type="email" autoComplete="email" autoFocus />
      {state.error ? <p role="alert" className="text-sm font-medium text-destructive">{state.error}</p> : null}
      <Button type="submit" size="xl" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        Send reset link
      </Button>
      <p className="text-center text-sm"><Link href="/ambassador" className="font-semibold text-primary hover:underline">Back to sign in</Link></p>
    </form>
  );
}

export function AmbassadorResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(ambassadorReset, none);
  return (
    <form action={action} className="game-card space-y-4 p-6 sm:p-7">
      <div>
        <h1 className="text-2xl font-semibold">Choose a new password</h1>
        <p className="mt-1 text-sm text-muted-foreground">Use at least 8 characters.</p>
      </div>
      <input type="hidden" name="token" value={token} />
      <Field id="password" label="New password" type="password" autoComplete="new-password" minLength={8} autoFocus />
      <Field id="confirm" label="Confirm new password" type="password" autoComplete="new-password" minLength={8} />
      {state.error ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {state.error} <Link href="/ambassador/forgot" className="underline">Get a new link</Link>
        </p>
      ) : null}
      <Button type="submit" size="xl" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        Update password
      </Button>
    </form>
  );
}
