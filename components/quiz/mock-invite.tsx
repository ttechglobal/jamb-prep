"use client";

import Link from "next/link";
import { Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { CopyButton } from "@/components/quiz/invite";
import { buttonVariants } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import { useAppState } from "@/lib/app-state";
import { whatsappShare } from "@/lib/community/links";
import { getRewards } from "@/lib/rewards/client";

/** This student's invite code, or null while it loads, for a guest, or if it could not be read. */
export function useInviteCode() {
  const { isGuest } = useAppState();
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    if (isGuest) return;
    let live = true;
    getRewards().then(
      (r) => live && setCode(r.code),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [isGuest]);

  return isGuest ? null : code;
}

/** A mock's link. With an invite code in it, a friend who signs up counts for the student who sent it. */
export const mockLink = (code: string, invite: string | null) => `${window.location.origin}/quiz/${code}${invite ? `?ref=${invite}` : ""}`;

const message = (code: string, invite: string) => `Take the JAMB mock on JAMB Prep with me and see who scores higher: ${mockLink(code, invite)}`;

/** The other way to the next mock: 2 friends who create accounts. `friends` is how many have since the rule began. */
export function MockInvite({ code, friends, compact }: { code: string; friends: number; compact?: boolean }) {
  const { isGuest } = useAppState();
  const invite = useInviteCode();

  // One line inside another card, for a signed-in student.
  if (compact) {
    const line = "mt-2 flex min-h-11 items-center justify-center text-center text-sm font-semibold text-gold-ink underline underline-offset-4";
    const label = `Or invite 2 friends (${friends % 2} of 2 joined)`;
    return invite ? (
      <a
        href={whatsappShare(message(code, invite))}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track("invite_shared", { via: "mock" })}
        className={line}
      >
        {label}
      </a>
    ) : (
      <Link href="/invite" className={line}>
        {label}
      </Link>
    );
  }

  return (
    <section aria-label="Invite friends" className="game-card p-4">
      <h2 className="text-lg font-semibold">Or invite 2 friends</h2>
      {isGuest ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            Create a free account to get your invite link. Every 2 friends who sign up with it open one more mock for you.
          </p>
          <Link href={`/register?mock=${code}`} className={buttonVariants({ variant: "outline", size: "xl", className: "mt-3 w-full" })}>
            Create free account
          </Link>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Every 2 friends who create an account with your link open one more mock for you.</p>
          <p role="status" className="mt-2 font-display font-semibold">
            {friends % 2} of 2 friends joined
          </p>
          {invite ? (
            <>
              <a
                href={whatsappShare(message(code, invite))}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track("invite_shared", { via: "mock" })}
                className={buttonVariants({ size: "xl", className: "mt-3 w-full" })}
              >
                <Share2 aria-hidden /> Invite on WhatsApp
              </a>
              <CopyButton text={mockLink(code, invite)} label="Copy my invite link" className="mt-2 w-full" />
            </>
          ) : (
            <Link href="/invite" className={buttonVariants({ variant: "outline", size: "xl", className: "mt-3 w-full" })}>
              Get my invite link
            </Link>
          )}
        </>
      )}
    </section>
  );
}
