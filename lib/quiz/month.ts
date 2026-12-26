import { supabase } from "@/lib/supabase/client";

/** A month's mock ranking and a student's own mocks. */

export interface RankRow {
  rank: number;
  name: string;
  course?: string | null;
  /** Out of 400. In a month's ranking, the average of the mocks sat. */
  score: number;
  /** How many mocks the average covers. */
  mocks?: number;
  me?: boolean;
}

export interface MockMonth {
  takers: number;
  average: number | null;
  highest: number | null;
  mocks: { code: string; title: string; opensAt: string; closesAt: string }[];
  rows: RankRow[];
  me: (RankRow & { gap: number | null }) | null;
}

export interface MyMock {
  code: string;
  title: string;
  opensAt: string;
  name: string;
  course: string | null;
  score: number;
  correct: number;
  total: number;
  answered: number;
  durationSec: number;
  /** Times they left the paper. Null when it was not counted. */
  left: number | null;
  rank: number;
  finishers: number;
  topics: { subjectId: string; topic: string; correct: number; total: number }[];
}

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(name, args);
  if (error) throw new Error("Couldn't load the mock. Check your connection and try again.");
  return data as T;
}

export const mockMonth = (month: string) => rpc<MockMonth>("mock_month", { p_month: month });
export const myMocks = () => rpc<MyMock[]>("my_mocks");

/** As a guest, before signing in to an account: a ticket that brings the mock along. Never holds up the sign-in. */
export async function guestMockTicket() {
  try {
    return await rpc<string | null>("mock_ticket");
  } catch {
    return null;
  }
}

export async function claimMock(ticket: string) {
  try {
    await rpc("mock_claim", { p_ticket: ticket });
  } catch {
    // The mock stays on the board under the name typed.
  }
}
