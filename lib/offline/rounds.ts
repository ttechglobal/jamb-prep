/** Rounds played on the device, kept until they reach the account (and a few after, to look back at). */
import { openBank, request } from "@/lib/offline/bank";
import type { OptionKey, PublicQuestion, QuestionReveal, SessionConfig, SessionResult } from "@/lib/types";

export interface DeviceRound {
  id: string;
  /** Set for a round taken over from the server: it goes up under this id, as the server already has `id`. */
  uploadId?: string;
  /** Answers the server already has, in a Shorts set it started. */
  already?: string[];
  /** Whose round it is. It is only ever uploaded to this account. */
  owner: string;
  config: SessionConfig;
  startedAt: number;
  deadlineAt: number | null;
  submittedAt?: number;
  items: { question: PublicQuestion; reveal: QuestionReveal }[];
  answers: Record<string, OptionKey>;
  /** Time spent on each answer, for the pace screens. */
  ms: Record<string, number>;
  touchedAt: number;
  result: SessionResult | null;
  sent: boolean;
}

const store = async (mode: IDBTransactionMode) => (await openBank()).transaction("rounds", mode).objectStore("rounds");

export async function getRound(id: string): Promise<DeviceRound | undefined> {
  return request(((await store("readonly")).get(id)));
}

export async function putRound(round: DeviceRound) {
  await request((await store("readwrite")).put(round));
}

export async function listRounds(owner: string): Promise<DeviceRound[]> {
  const all = (await request((await store("readonly")).getAll())) as DeviceRound[];
  return all.filter((r) => r.owner === owner);
}

export async function removeRound(id: string) {
  await request((await store("readwrite")).delete(id));
}
