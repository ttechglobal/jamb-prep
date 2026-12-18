"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase/client";
import { HOME_HREF } from "@/lib/path/flag";

type Errors = { password?: string; confirm?: string; form?: string };

/** Landing page for the emailed reset link, which signs the student in for this one change. */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  // The link signs the student in as it opens. Without that, there is no account to change.
  const [linkOk, setLinkOk] = useState<boolean | null>(null);

  useEffect(() => {
    const auth = supabase().auth;
    const { data: listener } = auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setLinkOk(true);
    });
    // The link is read on page load; give it a moment before calling it dead.
    const timer = window.setTimeout(async () => {
      const { data } = await auth.getSession();
      setLinkOk(!!data.session && !data.session.user.is_anonymous);
    }, 1200);
    return () => {
      listener.subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  if (linkOk === false) {
    return (
      <div className="game-card p-6 text-center sm:p-7" role="alert">
        <h1 className="text-2xl font-semibold">This link has expired</h1>
        <p className="mt-1 text-sm text-muted-foreground">Reset links work once and run out quickly. Request a new one.</p>
        <Link href="/forgot-password" className={buttonVariants({ size: "xl", className: "mt-6 w-full" })}>
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <div className="game-card p-6 sm:p-7">
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      <p className="mt-1 text-sm text-muted-foreground">Use at least 8 characters. Your account and premium stay as they are.</p>
      <form
        noValidate
        className="mt-6 space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const next: Errors = {};
          if (password.length < 8) next.password = "Password must be at least 8 characters.";
          else if (confirm !== password) next.confirm = "The two passwords don't match.";
          setErrors(next);
          if (Object.keys(next).length) return;
          setPending(true);
          const { error: failed } = await supabase().auth.updateUser({ password });
          setPending(false);
          if (failed) {
            const same = failed.code === "same_password";
            return setErrors({ form: same ? "Choose a password you haven't used before." : "This reset link has expired. Request a new one." });
          }
          toast.success("Password updated.");
          router.push(HOME_HREF);
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrors({});
            }}
            className="h-12 text-base"
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "password-error" : undefined}
          />
          {errors.password ? <p id="password-error" className="text-sm text-destructive">{errors.password}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm">Confirm new password</Label>
          <Input
            id="confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              setErrors({});
            }}
            className="h-12 text-base"
            aria-invalid={!!errors.confirm}
            aria-describedby={errors.confirm ? "confirm-error" : undefined}
          />
          {errors.confirm ? <p id="confirm-error" className="text-sm text-destructive">{errors.confirm}</p> : null}
        </div>
        {errors.form ? <p role="alert" className="text-sm text-destructive">{errors.form}</p> : null}
        <Button type="submit" size="xl" className="w-full" disabled={pending || linkOk === null}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Update password
        </Button>
      </form>
    </div>
  );
}
