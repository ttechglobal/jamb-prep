import Link from "next/link";
import { Suspense } from "react";
import { adminDb } from "@/lib/admin/auth";
import { Button } from "@/components/ui/button";
import { emailSecret } from "@/lib/email/resend";
import { validUnsubscribe } from "@/lib/email/tokens";

export const metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };

type Params = Promise<{ u?: string; t?: string; done?: string }>;

async function unsubscribe(form: FormData) {
  "use server";
  const user = String(form.get("u") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(user) || !validUnsubscribe(user, String(form.get("t") ?? ""), emailSecret())) return;
  await adminDb().from("email_optouts").upsert({ user_id: user });
  const { redirect } = await import("next/navigation");
  redirect(`/unsubscribe?u=${user}&t=${form.get("t")}&done=1`);
}

/** Opening the link changes nothing (mail scanners open links); the button does. */
export default function UnsubscribePage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<p className="py-10 text-center text-muted-foreground">Loading…</p>}>
      <UnsubscribeCard searchParams={searchParams} />
    </Suspense>
  );
}

async function UnsubscribeCard({ searchParams }: { searchParams: Params }) {
  const { u = "", t = "", done } = await searchParams;
  const valid = /^[0-9a-f-]{36}$/.test(u) && validUnsubscribe(u, t, emailSecret());
  return (
    <div className="game-card p-6 text-center sm:p-7">
      {!valid ? (
        <>
          <h1 className="text-2xl font-semibold">This link isn&apos;t valid</h1>
          <p className="mt-1 text-sm text-muted-foreground">Open the unsubscribe link from the email again.</p>
        </>
      ) : done ? (
        <>
          <h1 className="text-2xl font-semibold">You&apos;re unsubscribed</h1>
          <p className="mt-1 text-sm text-muted-foreground">No more practice emails. You&apos;ll still get emails about your account, like password resets.</p>
        </>
      ) : (
        <form action={unsubscribe}>
          <h1 className="text-2xl font-semibold">Stop practice emails?</h1>
          <p className="mt-1 text-sm text-muted-foreground">You&apos;ll still get emails about your account, like password resets.</p>
          <input type="hidden" name="u" value={u} />
          <input type="hidden" name="t" value={t} />
          <Button type="submit" size="xl" className="mt-6 w-full">Unsubscribe</Button>
        </form>
      )}
      <p className="mt-6 text-sm">
        <Link href="/" className="font-semibold text-primary hover:underline">Back to JAMB Prep</Link>
      </p>
    </div>
  );
}
