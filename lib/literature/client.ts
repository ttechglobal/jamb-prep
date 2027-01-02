import { HOUR, MINUTE, cached, clearUserCache } from "@/lib/cache";
import { supabase } from "@/lib/supabase/client";
import { fromPool, lostConnection, offlineFirst, pool, sendLater } from "@/lib/offline/keep";
import type { LiteratureBankQuestion, LiteraturePart, LiteraturePartRow } from "./index";

// "user:" keys are never written to the device, so Premium notes are not left behind on a shared phone.

export function getLiteratureList(text: string): Promise<LiteraturePartRow[]> {
  return cached(`user:literature-list:${text}`, 5 * MINUTE, () =>
    offlineFirst(`literature-list:${text}`, async () => {
      const { data, error } = await supabase().rpc("literature_list", { p_text: text });
      if (error) throw error;
      return data as LiteraturePartRow[];
    }),
  );
}

/** Throws with the message "premium_required" when this account cannot open the part. */
export function getLiteraturePart(text: string, part: number): Promise<LiteraturePart> {
  return cached(`user:literature:${text}:${part}`, HOUR, () =>
    offlineFirst(`literature:${text}:${part}`, async () => {
      const { data, error } = await supabase().rpc("literature_part", { p_text: text, p_part: part });
      if (error) throw new Error(error.message);
      return data as LiteraturePart;
    }),
  );
}

/** Saves the score. Returns the XP added (0 after the first time), or null on a failure. */
export async function finishLiteraturePart(text: string, part: number, correct: number): Promise<{ awarded: number; queued?: boolean } | null> {
  const { data, error } = await supabase().rpc("literature_finish", { p_text: text, p_part: part, p_correct: correct });
  if (error && lostConnection(error)) {
    await sendLater({ kind: "literature", id: text, number: part, correct }).catch(() => {});
    return { awarded: 0, queued: true };
  }
  if (error) return null;
  clearUserCache();
  return data as { awarded: number };
}

// Question ids already met, kept on the device so a new round brings new questions.
const SEEN_KEY = "literature-seen";

function readSeen(): string[] {
  try {
    const seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(seen) ? seen : [];
  } catch {
    return [];
  }
}

export function markLiteratureSeen(ids: string[]) {
  try {
    const kept = [...readSeen().filter((id) => !ids.includes(id)), ...ids].slice(-600);
    localStorage.setItem(SEEN_KEY, JSON.stringify(kept));
  } catch {
    // Private browsing: rounds may repeat.
  }
}

/** A round of 5 or 10 from one part, or from the whole text (part null). */
export async function getLiteratureQuestions(text: string, part: number | null, count: number): Promise<LiteratureBankQuestion[]> {
  const { data, error } = await supabase().rpc("literature_practice", { p_text: text, p_part: part, p_count: count, p_seen: readSeen() });
  const key = `literature-met:${text}:${part ?? "all"}`;
  if (error) {
    // Offline, from the questions met before.
    const met = lostConnection(error) ? await fromPool<LiteratureBankQuestion>(key, count) : [];
    if (met.length) return met;
    throw new Error(error.message);
  }
  void pool(key, data as LiteratureBankQuestion[]).catch(() => {});
  return data as LiteratureBankQuestion[];
}
