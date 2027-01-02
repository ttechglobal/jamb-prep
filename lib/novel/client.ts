import { HOUR, MINUTE, cached, clearUserCache } from "@/lib/cache";
import { supabase } from "@/lib/supabase/client";
import { fromPool, lostConnection, offlineFirst, pool, sendLater } from "@/lib/offline/keep";
import type { NovelBankQuestion, NovelChapter, NovelChapterRow } from "./index";

// "user:" keys are never written to the device, so Premium notes are not left behind on a shared phone.

export function getNovelList(): Promise<NovelChapterRow[]> {
  return cached("user:novel-list", 5 * MINUTE, () =>
    offlineFirst("novel-list", async () => {
      const { data, error } = await supabase().rpc("novel_list");
      if (error) throw error;
      return data as NovelChapterRow[];
    }),
  );
}

/** Throws with the message "premium_required" when this account cannot open the chapter. */
export function getNovelChapter(number: number): Promise<NovelChapter> {
  return cached(`user:novel:${number}`, HOUR, () =>
    offlineFirst(`novel:${number}`, async () => {
      const { data, error } = await supabase().rpc("novel_chapter", { p_number: number });
      if (error) throw new Error(error.message);
      return data as NovelChapter;
    }),
  );
}

/** Saves the score. Returns the XP added (0 after the first time), or null on a failure. Offline it is sent later. */
export async function finishNovelChapter(number: number, correct: number): Promise<{ awarded: number; queued?: boolean } | null> {
  const { data, error } = await supabase().rpc("novel_finish", { p_number: number, p_correct: correct });
  if (error && lostConnection(error)) {
    await sendLater({ kind: "novel", id: "novel", number, correct }).catch(() => {});
    return { awarded: 0, queued: true };
  }
  if (error) return null;
  clearUserCache();
  return data as { awarded: number };
}

// Question ids already met, kept on the device so a new round brings new questions without another database table.
const SEEN_KEY = "novel-seen";

function readSeen(): string[] {
  try {
    const seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(seen) ? seen : [];
  } catch {
    return [];
  }
}

export function markNovelSeen(ids: string[]) {
  try {
    const kept = [...readSeen().filter((id) => !ids.includes(id)), ...ids].slice(-250);
    localStorage.setItem(SEEN_KEY, JSON.stringify(kept));
  } catch {
    // Private browsing: rounds may repeat.
  }
}

/** Ten questions from a chapter, or the 20-question mock. Throws "premium_required" like the chapters do. */
export async function getNovelQuestions(set: number | "mock"): Promise<NovelBankQuestion[]> {
  const p_seen = readSeen();
  const { data, error } = set === "mock" ? await supabase().rpc("novel_mock", { p_seen }) : await supabase().rpc("novel_practice", { p_number: set, p_seen });
  if (error) {
    // Offline, from the questions met before in this chapter or the whole book.
    const met = lostConnection(error) ? await fromPool<NovelBankQuestion>(`novel-met:${set}`, set === "mock" ? 20 : 10) : [];
    if (met.length) return met;
    throw new Error(error.message);
  }
  void pool(`novel-met:${set}`, data as NovelBankQuestion[]).catch(() => {});
  return data as NovelBankQuestion[];
}
