import { HOUR, MINUTE, cached, clearUserCache } from "@/lib/cache";
import { supabase } from "@/lib/supabase/client";
import type { NovelChapter, NovelChapterRow } from "./index";

// "user:" keys are never written to the device, so Premium notes are not left behind on a shared phone.

export function getNovelList(): Promise<NovelChapterRow[]> {
  return cached("user:novel-list", 5 * MINUTE, async () => {
    const { data, error } = await supabase().rpc("novel_list");
    if (error) throw error;
    return data as NovelChapterRow[];
  });
}

/** Throws with the message "premium_required" when this account cannot open the chapter. */
export function getNovelChapter(number: number): Promise<NovelChapter> {
  return cached(`user:novel:${number}`, HOUR, async () => {
    const { data, error } = await supabase().rpc("novel_chapter", { p_number: number });
    if (error) throw new Error(error.message);
    return data as NovelChapter;
  });
}

/** Saves the score. Returns the XP added (0 after the first time), or null on a failure. */
export async function finishNovelChapter(number: number, correct: number): Promise<{ awarded: number } | null> {
  const { data, error } = await supabase().rpc("novel_finish", { p_number: number, p_correct: correct });
  if (error) return null;
  clearUserCache();
  return data as { awarded: number };
}
