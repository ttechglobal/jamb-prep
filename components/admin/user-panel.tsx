"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { grantPremium, loadUserPanel, revokePremium } from "@/app/admin/actions";
import { ago, formatDate } from "@/components/admin/period-nav";
import { naira } from "@/lib/admin/premium";
import type { PanelResult, UserPanel } from "@/lib/admin/types";
import { buttonVariants } from "@/components/ui/button";
import { accountLabel, isPhoneEmail } from "@/lib/auth/phone";
import { SUBJECTS } from "@/lib/catalog";
import { MODE_LABEL } from "@/lib/engine/presets";
import { isPremium, planPrice, premiumPlans, type PlanMonths } from "@/lib/premium";
import { cn } from "@/lib/utils";

const subjectName = (id: string) => SUBJECTS.find((s) => s.id === id)?.shortName ?? id;
const STATUS: Record<string, string> = { in_progress: "Not finished", submitted: "Finished", expired: "Timed out", abandoned: "Left" };

/** Everything about one student, loaded in one call when opened. Marking them paid is done here. */
export function UserPanelBody({ id, onPremiumChange }: { id: string; onPremiumChange: (id: string, until: string | null) => void }) {
  const [panel, setPanel] = useState<UserPanel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [months, setMonths] = useState<PlanMonths>(() => premiumPlans()[0].months);
  const [amount, setAmount] = useState(() => String(planPrice(premiumPlans()[0].months)));
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    void loadUserPanel(id).then((r) => {
      if (!live) return;
      if (r.data) setPanel(r.data);
      else setError(r.error);
    });
    return () => {
      live = false;
    };
  }, [id]);

  function run(action: () => Promise<PanelResult<UserPanel>>) {
    start(async () => {
      const r = await action();
      if (!r.data) return setError(r.error);
      setError(null);
      setPanel(r.data);
      onPremiumChange(id, r.data.premium_until);
    });
  }

  if (error && !panel) return <p role="alert">{error}</p>;
  if (!panel)
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
      </p>
    );

  const { user: u, recent, premium_until: until, payments } = panel;
  const active = isPremium(until);
  const subjects = Object.entries(u.subjects)
    .map(([subject, v]) => ({ subject, ...v, accuracy: v.answered ? Math.round((v.correct / v.answered) * 100) : 0 }))
    .sort((a, b) => b.answered - a.answered);

  return (
    <>
      <div>
        <p className="text-2xl font-semibold leading-tight">{u.name ?? "No name"}</p>
        <p className="text-muted-foreground">{u.email ? accountLabel(u.email) : "No contact"}</p>
        <p className="text-sm text-muted-foreground">
          Joined {formatDate(u.joined)} · last signed in {ago(u.last_sign_in)}
        </p>
        {u.email ? (
          <a
            href={isPhoneEmail(u.email) ? `https://wa.me/${u.email.split("@")[0]}` : `mailto:${u.email}`}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: "outline", size: "lg", className: "mt-3" }))}
          >
            {isPhoneEmail(u.email) ? "Message on WhatsApp" : "Send an email"}
          </a>
        ) : null}
      </div>

      <section className="game-card p-4" aria-labelledby="plan-t">
        <h3 id="plan-t" className="text-lg font-semibold">
          Plan
        </h3>
        <p className="mt-1 text-sm">
          {active ? (
            <>
              <b className="text-gold-ink">Premium</b> until {formatDate(until)}
            </>
          ) : until ? (
            <>Premium ended {formatDate(until)}</>
          ) : (
            "Free"
          )}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="months">
            Plan
          </label>
          <select
            id="months"
            value={months}
            onChange={(e) => {
              const next = Number(e.target.value) as PlanMonths;
              setMonths(next);
              setAmount(String(planPrice(next)));
            }}
            className="h-11 rounded-xl border-2 bg-card px-3"
          >
            <option value={2}>2 months</option>
            <option value={6}>6 months</option>
          </select>
          <label className="sr-only" htmlFor="amount">
            Amount in naira
          </label>
          <input id="amount" type="number" min={1} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-11 w-28 rounded-xl border-2 px-3" />
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => grantPremium(id, Number(amount), months))}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-60"
          >
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {active ? `Add ${months} more months` : `Mark as paid, ${months} months`}
          </button>
        </div>
        {error ? (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {active ? (
          <button type="button" disabled={pending} onClick={() => run(() => revokePremium(id))} className="mt-2 text-sm font-semibold text-destructive underline-offset-2 hover:underline">
            Remove Premium (mistake)
          </button>
        ) : null}
        {payments.length ? (
          <ul className="mt-3 divide-y text-sm">
            {payments.map((p, i) => (
              <li key={i} className="flex justify-between py-1.5">
                <span>{formatDate(p.paid_at)}</span>
                <span className="font-semibold">{naira(p.amount_kobo)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section aria-label="Numbers" className="grid grid-cols-2 gap-3">
        <Mini label="Rounds" value={u.sessions} />
        <Mini label="Questions" value={u.questions} />
        <Mini label="XP" value={u.xp} />
        <Mini label="Streak" value={u.streak} />
      </section>

      <section className="game-card p-4" aria-labelledby="subj-t">
        <h3 id="subj-t" className="text-lg font-semibold">
          Subjects
        </h3>
        {subjects.length ? (
          <ul className="mt-2 space-y-2.5">
            {subjects.map((s) => (
              <li key={s.subject}>
                <div className="flex items-baseline gap-2 text-sm">
                  <span className="font-semibold">{subjectName(s.subject)}</span>
                  <span className="ml-auto text-muted-foreground">
                    {s.correct} of {s.answered} right ({s.accuracy}%)
                  </span>
                </div>
                <div className="mt-1 h-2.5 rounded-full bg-muted">
                  <div className="h-2.5 rounded-full bg-primary" style={{ width: `${s.accuracy}%` }} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">No questions answered yet.</p>
        )}
      </section>

      <section className="game-card p-4" aria-labelledby="recent-t">
        <h3 id="recent-t" className="text-lg font-semibold">
          Latest rounds
        </h3>
        {recent.length ? (
          <ul className="mt-1 divide-y text-sm">
            {recent.slice(0, 8).map((r, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 py-1.5">
                <span>
                  {MODE_LABEL[r.mode as keyof typeof MODE_LABEL] ?? r.mode} · <span className="text-muted-foreground">{ago(r.started_at)}</span>
                </span>
                <span className="text-right text-muted-foreground">
                  {STATUS[r.status] ?? r.status}
                  {r.utme_score !== null ? ` · ${r.utme_score}/400` : r.accuracy !== null ? ` · ${r.accuracy}%` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">No rounds yet.</p>
        )}
      </section>
    </>
  );
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
    <div className="game-card p-3">
      <p className="text-sm font-semibold text-muted-foreground">{label}</p>
      <p className="font-display text-2xl font-semibold leading-tight">{value}</p>
    </div>
  );
}
