"use client";

import { useState } from "react";
import { Drawer } from "@/components/admin/drawer";
import { ago, Th } from "@/components/admin/period-nav";
import { UserPanelBody } from "@/components/admin/user-panel";
import { accountLabel, isPhoneEmail } from "@/lib/auth/phone";

export interface Likely {
  id: string;
  name: string | null;
  email: string | null;
  /** Days practised, and rounds started, in the last 30 days. */
  days: number;
  rounds: number;
  last_active: string | null;
  tapped: boolean;
  ambassador: string | null;
}

/** A chat with this student, for accounts made with a phone number. */
const chat = (email: string | null) => (email && isPhoneEmail(email) ? `https://wa.me/${email.split("@")[0]}` : null);

/** Free students worth a message: they keep coming back, or they have tapped Subscribe. */
export function LikelyToPay({ rows, taps, countingTaps, days }: { rows: Likely[]; taps: number; countingTaps: boolean; days: number }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rows.find((r) => r.id === openId);

  return (
    <section className="game-card overflow-x-auto p-4" aria-labelledby="likely-t">
      <h2 id="likely-t" className="text-lg font-semibold">
        Likely to pay
      </h2>
      <p className="text-sm text-muted-foreground">
        Free students who practised on 3 or more days in the last 30, or tapped Subscribe.{" "}
        {countingTaps ? `${taps} ${taps === 1 ? "person" : "people"} tapped Subscribe in the last ${days} days.` : "Taps on Subscribe are counted from now on."}
      </p>
      {rows.length ? (
        <table className="mt-2 w-full min-w-[32rem] text-left text-sm">
          <thead className="border-b text-muted-foreground">
            <tr>
              <Th>Student</Th>
              <Th>Last active</Th>
              <Th right>Days (30d)</Th>
              <Th right>Rounds</Th>
              <Th right>Message</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => {
              const link = chat(r.email);
              return (
                <tr key={r.id}>
                  <td className="px-3 py-2">
                    <button type="button" onClick={() => setOpenId(r.id)} className="text-left font-semibold text-primary underline-offset-2 hover:underline">
                      {r.name ?? "No name"}
                    </button>
                    {r.tapped ? <span className="ml-2 rounded-lg bg-gold-soft px-2 py-0.5 text-xs font-semibold text-gold-ink">Tapped Subscribe</span> : null}
                    <p className="text-xs text-muted-foreground">
                      {r.email ? accountLabel(r.email) : "No contact"}
                      {r.ambassador ? ` · from ${r.ambassador}` : ""}
                    </p>
                  </td>
                  <td className="px-3 py-2">{ago(r.last_active)}</td>
                  <td className="px-3 py-2 text-right font-semibold">{r.days}</td>
                  <td className="px-3 py-2 text-right">{r.rounds}</td>
                  <td className="px-3 py-2 text-right">
                    {link ? (
                      <a href={link} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-2 hover:underline">
                        WhatsApp
                      </a>
                    ) : (
                      <span className="text-muted-foreground">{r.email ? "Email only" : "–"}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Nobody yet.</p>
      )}

      {open ? (
        <Drawer title={open.name ?? "Student"} onClose={() => setOpenId(null)}>
          <UserPanelBody id={open.id} onPremiumChange={() => {}} />
        </Drawer>
      ) : null}
    </section>
  );
}
