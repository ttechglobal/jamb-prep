"use client";

import Link from "next/link";
import { ArrowLeft, Check, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppState } from "@/lib/app-state";
import { REDEEM_NAIRA, REDEEM_POINTS, getRewards, naira, points, redeemPoints, type Network, type RedeemKind, type Rewards } from "@/lib/rewards/client";
import { cn } from "@/lib/utils";

const NETWORKS: { id: Network; label: string }[] = [
  { id: "mtn", label: "MTN" },
  { id: "airtel", label: "Airtel" },
  { id: "glo", label: "Glo" },
  { id: "9mobile", label: "9mobile" },
];
const STATUS = {
  pending: { label: "Pending", tone: "bg-gold-soft text-gold-ink" },
  paid: { label: "Paid", tone: "bg-success-soft text-primary" },
  rejected: { label: "Returned", tone: "bg-muted text-muted-foreground" },
} as const;

const chip = (on: boolean) =>
  cn(
    "flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-b-4 px-3 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
    on ? "border-primary bg-secondary text-secondary-foreground" : "border-border bg-card",
  );

/** Redeem points for airtime or data. Design: Rewards and Progress canvas, screen 2. */
export function RedeemPage() {
  const { isGuest } = useAppState();
  const [data, setData] = useState<Rewards | null>(null);
  const [kind, setKind] = useState<RedeemKind>("airtime");
  const [network, setNetwork] = useState<Network>("mtn");
  const [units, setUnits] = useState(1);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    getRewards()
      .then(setData)
      .catch(() => toast.error("Couldn't load your points. Check your connection and refresh."));
  }, []);
  useEffect(() => {
    if (!isGuest) load();
  }, [isGuest, load]);

  if (isGuest) return <p className="mx-auto max-w-xl">Create your account to use points.</p>;
  if (!data) {
    return (
      <div className="grid place-items-center py-16 text-muted-foreground" aria-busy="true">
        <Loader2 className="size-7 animate-spin" aria-hidden />
      </div>
    );
  }

  const maxUnits = Math.floor(data.points / REDEEM_POINTS);
  const enough = maxUnits >= 1;
  const chosen = Math.min(units, Math.max(maxUnits, 1));
  const tidy = phone.replace(/\D/g, "");
  const phoneOk = /^(0|234)?[789][01]\d{8}$/.test(tidy);
  const networkLabel = NETWORKS.find((n) => n.id === network)!.label;

  async function submit() {
    if (!phoneOk || !enough) return;
    setBusy(true);
    setError(null);
    const problem = await redeemPoints(kind, network, phone, chosen);
    setBusy(false);
    if (problem) return setError(problem);
    toast.success("Request sent. We will message you when it is paid.");
    setPhone("");
    setUnits(1);
    load();
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <div className="flex items-center gap-2">
        <Link href="/invite" aria-label="Back to Invite and earn" className="grid size-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <h1 className="text-3xl font-semibold leading-tight">Redeem points</h1>
      </div>

      <section className="game-card flex items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm text-muted-foreground">You have</p>
          <p className="font-display text-3xl font-semibold leading-tight">
            {points(data.points)} <span className="text-base text-gold-ink">points</span>
          </p>
        </div>
        <span className={cn("rounded-full px-3 py-1 text-sm font-bold", enough ? "bg-success-soft text-primary" : "bg-muted text-muted-foreground")}>
          {enough ? "Enough to redeem" : `${points(REDEEM_POINTS - data.points)} to go`}
        </span>
      </section>

      {enough ? (
        <>
          <fieldset>
            <legend className="mb-2 font-display text-sm font-semibold text-muted-foreground">What do you want?</legend>
            <div className="grid grid-cols-2 gap-2.5">
              {(["airtime", "data"] as const).map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>
                  {kind === k ? <Check className="size-4" strokeWidth={3} aria-hidden /> : null}
                  {k === "airtime" ? "Airtime" : "Data"}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 font-display text-sm font-semibold text-muted-foreground">How much?</legend>
            <div className="flex flex-col gap-2.5">
              {[1, 2, 3].map((u) => {
                const ok = u <= maxUnits;
                return (
                  <button
                    key={u}
                    type="button"
                    disabled={!ok}
                    aria-pressed={chosen === u}
                    onClick={() => setUnits(u)}
                    className={cn(chip(chosen === u && ok), "justify-between disabled:opacity-55")}
                  >
                    <span>{naira(u * REDEEM_NAIRA)}</span>
                    <span className="font-medium text-muted-foreground">{ok ? `${points(u * REDEEM_POINTS)} points` : `Needs ${points(u * REDEEM_POINTS)} points`}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor="phone" className="mb-2 block font-display text-sm font-semibold text-muted-foreground">
              Phone number to credit
            </label>
            <Input id="phone" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-14 text-lg font-semibold" />
            <div role="group" aria-label="Network" className="mt-2.5 grid grid-cols-4 gap-2">
              {NETWORKS.map((n) => (
                <button key={n.id} type="button" aria-pressed={network === n.id} onClick={() => setNetwork(n.id)} className={cn(chip(network === n.id), "px-1 text-sm")}>
                  {n.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-secondary p-4">
            <p className="font-semibold">
              {naira(chosen * REDEEM_NAIRA)} {networkLabel} {kind} to {phone.trim() || "your number"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Costs {points(chosen * REDEEM_POINTS)} points. You keep {points(data.points - chosen * REDEEM_POINTS)}. We pay by hand and message you when it is sent.
            </p>
          </div>
          {error ? (
            <p role="alert" className="text-sm font-semibold text-destructive">
              {error}
            </p>
          ) : null}
          <Button variant="gold" size="xl" disabled={busy || !phoneOk} onClick={submit}>
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Redeem {points(chosen * REDEEM_POINTS)} points
          </Button>
        </>
      ) : (
        <p className="game-card p-4 text-sm text-muted-foreground">
          You can redeem from {points(REDEEM_POINTS)} points. Share your code to get there.{" "}
          <Link href="/invite" className="font-semibold text-primary hover:underline">
            Invite friends
          </Link>
        </p>
      )}

      {data.requests.length > 0 ? (
        <section aria-labelledby="requests-title">
          <h2 id="requests-title" className="font-display text-lg font-semibold">
            Your requests
          </h2>
          <ul className="game-card mt-2 divide-y-2 px-4">
            {data.requests.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {naira(r.naira)} {NETWORKS.find((n) => n.id === r.network)?.label} {r.kind}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {new Date(r.at).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}, {r.phone}
                  </span>
                </span>
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", STATUS[r.status].tone)}>{STATUS[r.status].label}</span>
              </li>
            ))}
          </ul>
          {data.requests.some((r) => r.status === "rejected") ? <p className="mt-2 text-xs text-muted-foreground">Returned means we could not send it, and the points are back with you.</p> : null}
        </section>
      ) : null}
    </div>
  );
}
