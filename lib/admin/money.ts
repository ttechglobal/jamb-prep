import "server-only";
import { adminRpc } from "@/lib/admin/data";
import type { Source } from "@/lib/admin/source";
import { windowArgs, type Window } from "@/lib/admin/window";

export interface Money {
  in_kobo: number;
  in_count: number;
  out_kobo: number;
  out_count: number;
  /** Earned by ambassadors and not asked for yet. */
  later_kobo: number;
  payouts: { id: string; name: string; email: string; kobo: number; at: string }[];
  rewards: { id: string; name: string; kind: string; network: string; phone: string; naira: number; at: string }[];
  payments: { id: string; user_id: string; name: string | null; email: string | null; kobo: number; at: string; premium_until: string | null; source: Source | null; by_name: string | null }[];
  paid_out: { id: string; name: string; kind: "payout" | "reward"; kobo: number; at: string; detail: string | null }[];
}

/** One read shared by the Money tabs. */
export const moneyPage = (w: Window) => adminRpc<Money>("admin_money", windowArgs(w));
