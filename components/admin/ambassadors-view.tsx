"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { loadAmbassadorPanel, payPayout, recordPayout } from "@/app/admin/actions";
import { Drawer } from "@/components/admin/drawer";
import { formatDate, Th } from "@/components/admin/period-nav";
import { naira } from "@/lib/admin/premium";
import type { AmbassadorPanel, PanelResult } from "@/lib/admin/types";
import { accountLabel } from "@/lib/auth/phone";

export interface AmbassadorRow {
  id: string;
  name: string;
  email: string;
  code: string;
  created_at: string;
  signups: number;
  /** Referred students who have answered five or more questions. */
  practised: number;
  /** Referred students who answered on a second day. Missing until the database change is applied. */
  came_back?: number;
  paid: number;
  earned_kobo: number;
  paid_out_kobo: number;
  requested_kobo: number;
}

/** Owed now: earned, less what has been paid out. A pending request is still owed until it is marked paid. */
const owed = (r: AmbassadorRow) => Math.max(r.earned_kobo - r.paid_out_kobo, 0);

const share = (n: number, of: number) => (of > 0 ? `${n} (${Math.round((n / of) * 100)}%)` : `${n}`);

/**
 * Payout requests first, then each ambassador as one row. Opening one loads the people they brought in and their
 * payouts, in one call.
 */
export function AmbassadorsView({ rows }: { rows: AmbassadorRow[] }) {
  const [list, setList] = useState(rows);
  // A refresh hands down new rows. Search, sort and anything open stay as they were.
  const [from, setFrom] = useState(rows);
  if (from !== rows) {
    setFrom(rows);
    setList(rows);
  }
  const [openId, setOpenId] = useState<string | null>(null);
  const open = list.find((r) => r.id === openId);
  const requests = list.filter((r) => r.requested_kobo > 0);
  const total = list.reduce((n, r) => n + owed(r), 0);

  return (
    <>
      <section className="game-card overflow-x-auto p-4" aria-labelledby="each-t">
        <h2 id="each-t" className="text-lg font-semibold">
          Each ambassador
        </h2>
        <p className="text-sm text-muted-foreground">All time. Practised means 5 or more questions. Came back means a second day.</p>
        <table className="mt-2 w-full min-w-[34rem] text-left text-sm">
          <thead className="border-b text-muted-foreground">
            <tr>
              <Th>Ambassador</Th>
              <Th right>Joined</Th>
              <Th right>Came back</Th>
              <Th right>Practised</Th>
              <Th right>Owed</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {[...list]
              .sort((a, b) => b.signups - a.signups)
              .map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2">
                    <button type="button" onClick={() => setOpenId(r.id)} className="text-left font-semibold text-primary underline-offset-2 hover:underline">
                      {r.name}
                    </button>
                    <span className="block font-mono text-xs text-muted-foreground">{r.code}</span>
                  </td>
                  <td className="px-3 py-2 text-right font-display text-lg font-semibold">{r.signups}</td>
                  <td className="px-3 py-2 text-right font-semibold">{r.came_back === undefined ? "–" : share(r.came_back, r.signups)}</td>
                  <td className="px-3 py-2 text-right">{share(r.practised, r.signups)}</td>
                  <td className="px-3 py-2 text-right">{naira(owed(r))}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>

      <section className="game-card p-4" aria-labelledby="req-t">
        <h2 id="req-t" className="text-lg font-semibold">
          Payouts
        </h2>
        <p className="text-sm text-muted-foreground">
          {requests.length ? "Waiting to be paid. Open one to mark it paid." : "No requests waiting."} Owed in all: {naira(total)}.
        </p>
        {requests.length ? (
          <ul className="mt-1 divide-y text-sm">
            {requests.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                <button type="button" onClick={() => setOpenId(r.id)} className="text-left font-semibold text-primary underline-offset-2 hover:underline">
                  {r.name}
                </button>
                <span className="font-semibold">{naira(r.requested_kobo)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {open ? (
        <Drawer title={open.name} onClose={() => setOpenId(null)}>
          <AmbassadorPanelBody
            row={open}
            onPaidOut={(id, paidOut, requested) => setList((l) => l.map((r) => (r.id === id ? { ...r, paid_out_kobo: paidOut, requested_kobo: requested } : r)))}
          />
        </Drawer>
      ) : null}
    </>
  );
}

function AmbassadorPanelBody({ row, onPaidOut }: { row: AmbassadorRow; onPaidOut: (id: string, paidOut: number, requested: number) => void }) {
  const [panel, setPanel] = useState<AmbassadorPanel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    void loadAmbassadorPanel(row.id).then((r) => {
      if (!live) return;
      if (r.data) setPanel(r.data);
      else setError(r.error);
    });
    return () => {
      live = false;
    };
  }, [row.id]);

  function run(action: () => Promise<PanelResult<AmbassadorPanel>>) {
    start(async () => {
      const r = await action();
      if (!r.data) return setError(r.error);
      setError(null);
      setPanel(r.data);
      setAmount("");
      onPaidOut(
        row.id,
        r.data.payouts.filter((p) => p.status === "paid").reduce((n, p) => n + p.amount_kobo, 0),
        r.data.payouts.filter((p) => p.status === "requested").reduce((n, p) => n + p.amount_kobo, 0),
      );
    });
  }

  if (error && !panel) return <p role="alert">{error}</p>;
  if (!panel)
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
      </p>
    );

  const open = panel.payouts.find((p) => p.status === "requested");
  const available = Math.max(row.earned_kobo - row.paid_out_kobo - row.requested_kobo, 0);

  return (
    <>
      <div>
        <p className="text-muted-foreground">{row.email}</p>
        <p className="text-sm text-muted-foreground">
          Code <b className="font-mono">{row.code}</b> · ambassador since {formatDate(row.created_at)}
        </p>
      </div>

      <section aria-label="Numbers" className="grid grid-cols-2 gap-3">
        <Mini label="Signed up" value={String(row.signups)} />
        <Mini label="Paid" value={String(row.paid)} />
        <Mini label="Earned" value={naira(row.earned_kobo)} note="20% of what they paid" />
        <Mini label="Paid out" value={naira(row.paid_out_kobo)} />
      </section>

      <section className="game-card p-4" aria-labelledby="payout-t">
        <h3 id="payout-t" className="text-lg font-semibold">
          Payout
        </h3>
        {open ? (
          <>
            <p className="mt-1 text-sm">
              Requested <b>{naira(open.amount_kobo)}</b> on {formatDate(open.requested_at)}. Pay it, then mark it paid so it shows on their dashboard.
            </p>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => payPayout(row.id, open.id))}
              className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-60"
            >
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}I&apos;ve paid {naira(open.amount_kobo)}
            </button>
          </>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted-foreground">No open request. Available now: {naira(available)}.</p>
            {available > 0 ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor="payout-amount">
                  Amount paid in naira
                </label>
                <input
                  id="payout-amount"
                  type="number"
                  min={1}
                  step="any"
                  value={amount}
                  placeholder={String(available / 100)}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-11 w-32 rounded-xl border-2 px-3"
                />
                <button
                  type="button"
                  disabled={pending || !Number(amount)}
                  onClick={() => run(() => recordPayout(row.id, Number(amount)))}
                  className="h-11 rounded-xl border-2 px-4 font-semibold hover:bg-muted disabled:opacity-60"
                >
                  Record a payout
                </button>
              </div>
            ) : null}
          </>
        )}
        {error ? (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {panel.payouts.some((p) => p.status === "paid") ? (
          <ul className="mt-3 divide-y text-sm">
            {panel.payouts
              .filter((p) => p.status === "paid")
              .map((p) => (
                <li key={p.id} className="flex justify-between py-1.5">
                  <span>Paid {formatDate(p.paid_at)}</span>
                  <span className="font-semibold">{naira(p.amount_kobo)}</span>
                </li>
              ))}
          </ul>
        ) : null}
      </section>

      <section className="game-card p-4" aria-labelledby="people-t">
        <h3 id="people-t" className="text-lg font-semibold">
          People they brought in
        </h3>
        {panel.people.length ? (
          <ul className="mt-1 divide-y">
            {panel.people.map((p) => (
              <li key={p.id} className="py-2 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{p.name ?? "No name yet"}</span>
                  {p.paid_kobo > 0 ? <b className="text-success">Paid {naira(p.paid_kobo)}</b> : <span className="text-muted-foreground">Not paid</span>}
                </div>
                <p className="text-xs text-muted-foreground">
                  {p.email ? accountLabel(p.email) : ""} · joined {formatDate(p.joined)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">No sign-ups yet.</p>
        )}
      </section>
    </>
  );
}

function Mini({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="game-card p-3">
      <p className="text-sm font-semibold text-muted-foreground">{label}</p>
      <p className="font-display text-2xl font-semibold leading-tight">{value}</p>
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}
