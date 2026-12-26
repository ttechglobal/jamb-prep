"use client";

import Link from "next/link";
import { Check, Copy, Share2, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { COMMUNITY_JOIN_URL, whatsappShare } from "@/lib/community/links";

export function CopyButton({ text, label, variant = "outline", className }: { text: string; label: string; variant?: "outline" | "default"; className?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it by hand.");
    }
  }

  return (
    <Button type="button" size="lg" variant={variant} className={className} onClick={copy}>
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      {copied ? "Copied" : label}
    </Button>
  );
}

/** Passing the quiz on to friends: they land on the same paper and the same leaderboard. */
export function ShareQuiz({ message, link, title = "Challenge your friends", line = "Send them this quiz and compare scores." }: { message: string; link: string; title?: string; line?: string }) {
  const text = `${message} ${link}`;
  return (
    <section aria-label="Share with friends" className="game-card p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">{line}</p>
      <a href={whatsappShare(text)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "xl", className: "mt-3 w-full" })}>
        <Share2 aria-hidden />
        Share on WhatsApp
      </a>
      <CopyButton text={link} label="Copy link" className="mt-2 w-full" />
    </section>
  );
}

/** What the community is, for someone who has just taken one of its quizzes, and JAMB Prep behind it. */
export function CommunityInvite({ inApp = false }: { inApp?: boolean }) {
  return (
    <>
      <section aria-label="Join the community" className="rounded-3xl bg-brand-deep p-5 text-white">
        <Users className="size-7" aria-hidden />
        <h2 className="mt-2 text-xl font-semibold">Join the JAMB Prep 300+ Community</h2>
        <p className="mt-1 text-sm text-white/80">
          Stay consistent with us. Get two topics to study Monday to Friday, then a quiz and English games at the weekend.
        </p>
        <a href={COMMUNITY_JOIN_URL} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "gold", size: "xl", className: "mt-4 w-full" })}>
          Join the WhatsApp channel
        </a>
      </section>
      {inApp ? null : (
        <section aria-label="Practise on JAMB Prep" className="game-card p-4">
          <h2 className="text-lg font-semibold">Practise every day on JAMB Prep</h2>
          <p className="text-sm text-muted-foreground">Past questions with explanations, timed drills and full CBT mocks.</p>
          <Link href="/start" className={buttonVariants({ variant: "outline", size: "xl", className: "mt-3 w-full" })}>
            Start practising free
          </Link>
        </section>
      )}
    </>
  );
}
