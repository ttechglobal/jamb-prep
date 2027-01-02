import { HOUR, MINUTE, cached, clearUserCache } from "@/lib/cache";
import { lostConnection, offlineFirst, sendLater } from "@/lib/offline/keep";
import { supabase } from "@/lib/supabase/client";
import type { ReadCatalogue, ReadLesson } from "./types";

export function getReadCatalogue(): Promise<ReadCatalogue> {
  return cached("read:catalogue", 5 * MINUTE, async () => {
    const res = await fetch("/api/read/catalogue");
    if (!res.ok) throw new Error("Couldn't load the notes. Check your connection and try again.");
    return res.json();
  }, { persist: true });
}

/** Null when the lesson is gone (unpublished) rather than an error. */
export function getReadLesson(id: string): Promise<ReadLesson | null> {
  return cached(`read:lesson:${id}`, HOUR, async () => {
    const res = await fetch(`/api/read/lesson/${encodeURIComponent(id)}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error("Couldn't load this lesson. Check your connection and try again.");
    return res.json();
  }, { persist: true });
}

/** Warms the caches for a lesson the student is about to open (hover, focus, touch). Never throws. */
export function prefetchLesson(id: string, format: "embed" | "notes") {
  if (typeof navigator !== "undefined" && "connection" in navigator && (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  getReadLesson(id).catch(() => {});
  // The service worker keeps the page, so a lesson looked at once also opens offline.
  if (format === "embed") fetch(`/api/read/embed/${id}`).catch(() => {});
}

/** The ids of the lessons this student has finished. */
export function getReadDone(): Promise<string[]> {
  return cached("user:read-done", 10 * MINUTE, () =>
    offlineFirst("read-done", async () => {
      const { data, error } = await supabase().from("read_completions").select("lesson_id");
      if (error) throw error;
      return (data ?? []).map((r) => r.lesson_id as string);
    }),
  );
}

/** Tells the server the student finished a lesson. Returns the XP added (0 when they had finished it before), or null on a failure. Offline it is sent later. */
export async function awardRead(lessonId: string): Promise<{ awarded: number; xp: number; queued?: boolean } | null> {
  const later = async () => {
    await sendLater({ kind: "lesson", id: lessonId }).catch(() => {});
    return { awarded: 0, xp: 0, queued: true };
  };
  if (!navigator.onLine) return later();
  try {
    const { data } = await supabase().auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    const res = await fetch("/api/read/complete", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ lessonId }),
    });
    if (!res.ok) return null;
    clearUserCache();
    return res.json();
  } catch (err) {
    return lostConnection(err) ? later() : null;
  }
}
