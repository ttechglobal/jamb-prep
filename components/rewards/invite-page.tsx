"use client";

import Link from "next/link";
import { Check, Copy, Loader2, Send } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAppState } from "@/lib/app-state";
import { track, trackSection } from "@/lib/analytics";
import { POINTS, REDEEM_NAIRA, REDEEM_POINTS, getRewards, inviteLink, inviteMessage, naira, points, whatsappLink, type FriendStatus, type Rewards } from "@/lib/rewards/client";
import { cn } from "@/lib/utils";

const STATUS: Record<FriendStatus, { label: string; tone: string }> = {
  joined: { label: "Joined", tone: "bg-muted text-muted-foreground" },
  practised: { label: "Practised", tone: "bg-success-soft text-primary" },
  subscribed: { label: "Subscribed", tone: "bg-gold-soft text-gold-ink" },
};
const NOTE: Record<FriendStatus, string> = {
  joined: "Has not practised yet",
  practised: "Practised once",
  subscribed: "Practised, then subscribed",
};

/** Invite and earn. Design: Rewards and Progress canvas, screen 1. Rules: ../jambprep-design/rewards/SPEC.md. */
export function InvitePage() {
  const { isGuest } = useAppState();
  const [data, setData] = useState<Rewards | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    getRewards()
      .then(setData)
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    trackSection("invite");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!isGuest) load();
  }, [isGuest, load]);

  if (isGuest) {
    return (
      <div className="mx-auto max-w-xl">
        <h1 className="text-3xl font-semibold leading-tight">Invite friends, earn rewards</h1>
        <div className="game-card mt-4 p-5 text-center">
          <p className="font-display text-lg font-semibold">Create your account to invite friends</p>
          <p className="mt-1 text-sm text-muted-foreground">You get a code to share, and points you can swap for airtime or data.</p>
          <Link href="/register" className={buttonVariants({ size: "lg", className: "mt-3" })}>
            Create free account
          </Link>
        </div>
      </div>
    );
  }
  if (failed) {
    return (
      <div className="game-card mx-auto max-w-xl p-5 text-center">
        <p className="font-semibold">This did not load.</p>
        <Button variant="outline" size="lg" className="mt-2" onClick={load}>
          Try again
        </Button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="grid place-items-center py-16 text-muted-foreground" aria-busy="true">
        <Loader2 className="size-7 animate-spin" aria-hidden />
      </div>
    );
  }

  const origin = window.location.origin;
  const link = inviteLink(origin, data.code);
  const toGo = Math.max(REDEEM_POINTS - data.points, 0);
  const canRedeem = data.points >= REDEEM_POINTS;

  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteMessage(origin, data!.code));
      void track("invite_shared", { how: "copy" });
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Use Share on WhatsApp instead.");
    }
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">Invite friends, earn rewards</h1>

      <section aria-label="Your points" className="rounded-3xl border-b-[6px] border-black/30 bg-brand-deep p-5 text-white">
        <p className="text-sm text-white/85">Your points</p>
        <p className="flex items-baseline gap-2">
          <span className="font-display text-6xl font-semibold leading-none">{points(data.points)}</span>
          <span className="font-display text-lg font-semibold text-gold">points</span>
        </p>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/20" role="img" aria-label={`${Math.min(data.points, REDEEM_POINTS)} of ${REDEEM_POINTS} points to your first reward`}>
          <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min((data.points / REDEEM_POINTS) * 100, 100)}%` }} />
        </div>
        <p className="mt-2 text-sm">
          {canRedeem ? `You can redeem ${naira(REDEEM_NAIRA)} of airtime or data now.` : `${points(toGo)} more points to redeem ${naira(REDEEM_NAIRA)} of airtime or data.`}
        </p>
        {canRedeem ? (
          <Link href="/invite/redeem" className={buttonVariants({ variant: "gold", size: "xl", className: "mt-4 w-full" })}>
            Redeem points
          </Link>
        ) : (
          <p className="mt-4 rounded-2xl bg-white/10 py-3 text-center font-display font-semibold text-white/80">Redeem from {points(REDEEM_POINTS)} points</p>
        )}
      </section>

      <section aria-labelledby="code-title" className="game-card p-4">
        <p id="code-title" className="font-display text-sm font-semibold text-muted-foreground">
          Your invite code
        </p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <span className="font-display text-4xl font-semibold tracking-[0.12em] text-brand-deep">{data.code}</span>
          <Button variant="outline" size="lg" onClick={copy}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? "Copied" : "Copy invite"}
          </Button>
        </div>
        <a href={whatsappLink(origin, data.code)} target="_blank" rel="noopener noreferrer" onClick={() => void track("invite_shared", { how: "whatsapp" })} className={buttonVariants({ size: "xl", className: "mt-3 w-full" })}>
          <Send aria-hidden /> Share on WhatsApp
        </a>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          {link.replace(/^https?:\/\//, "")}. Your friend gets {POINTS.joined} points after their first round.
        </p>
      </section>

      <section aria-labelledby="earn-title" className="game-card p-4">
        <h2 id="earn-title" className="font-display text-lg font-semibold">
          How you earn
        </h2>
        <ul className="mt-3 flex flex-col gap-3">
          <Earn pts={POINTS.practised} tint="bg-sky-soft text-sky" title="A friend signs up and finishes a round." text="Every friend, no limit." />
          <Earn pts={POINTS.subscribed} tint="bg-gold-soft text-gold-ink" title="A friend subscribes." text={`On top of the ${POINTS.practised}.`} />
          <Earn
            pts={POINTS.joined}
            tint="bg-violet-soft text-violet"
            title="You joined with a friend's code."
            text={data.invited_by_friend ? (data.joined_bonus ? "Earned, and already in your points." : "Yours after you finish your first round.") : "Only if a friend's code was used when you signed up."}
          />
        </ul>
        <p className="mt-3 border-t-2 pt-3 text-sm text-muted-foreground">
          {points(REDEEM_POINTS)} points = {naira(REDEEM_NAIRA)} airtime or data.
        </p>
      </section>

      <section aria-labelledby="friends-title" className="game-card p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="friends-title" className="font-display text-lg font-semibold">
            Friends you invited
          </h2>
          {data.friends.length > 0 ? <span className="rounded-full bg-secondary px-3 py-1 text-sm font-bold text-secondary-foreground">{data.friends.length}</span> : null}
        </div>
        {data.friends.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Nobody yet. Share your code and they show up here when they join.</p>
        ) : (
          <ul className="mt-2">
            {data.friends.map((f, i) => (
              <li key={i} className="flex items-center gap-3 border-t-2 py-3 first:border-t-0">
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary font-display text-lg font-semibold text-secondary-foreground">
                  {f.name.charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{f.name}</span>
                  <span className="block text-sm text-muted-foreground">{NOTE[f.status]}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", STATUS[f.status].tone)}>{STATUS[f.status].label}</span>
                  <span className="font-display font-semibold">{f.points > 0 ? `+${f.points}` : "0 yet"}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.requests.length > 0 ? (
        <Link href="/invite/redeem" className="text-center font-display font-semibold text-primary hover:underline">
          Your reward requests
        </Link>
      ) : null}
    </div>
  );
}

function Earn({ pts, tint, title, text }: { pts: number; tint: string; title: string; text: string }) {
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-xl font-display text-sm font-semibold", tint)}>
        +{pts}
      </span>
      <p className="min-w-0 flex-1 leading-snug">
        <b>{title}</b> {text}
      </p>
    </li>
  );
}
