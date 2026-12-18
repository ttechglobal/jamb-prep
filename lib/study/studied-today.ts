import { useEffect, useState } from "react";
import { MINUTE, cached } from "@/lib/cache";
import { supabase } from "@/lib/supabase/client";

export type StudiedToday = { today: number; week: number; subjects: Record<string, number> };

/** Below this many students, "today" reads as empty, so the line falls back to the week. */
export const TODAY_MIN = 5;
/** A subject shows its own number only from this many students. */
export const SUBJECT_MIN = 3;

/** One small request every 10 minutes at most, and the server only recounts every 10 minutes too. */
export const getStudiedToday = () =>
  cached(
    "studied-today",
    10 * MINUTE,
    async () => {
      const { data, error } = await supabase().rpc("studied_today");
      if (error) throw new Error("studied_today_failed");
      return data as StudiedToday;
    },
    { persist: true },
  );

/** The numbers, or null while loading or if they can't be had. The line then just stays hidden. */
export function useStudiedToday() {
  const [data, setData] = useState<StudiedToday | null>(null);
  useEffect(() => {
    let live = true;
    getStudiedToday().then((d) => live && setData(d)).catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return data;
}

/** The headline: today when enough students studied, else this week, else nothing. */
export function headline(d: StudiedToday | null): string | null {
  if (!d) return null;
  const plural = (n: number) => `${n.toLocaleString("en-NG")} ${n === 1 ? "student" : "students"}`;
  if (d.today >= TODAY_MIN) return `${plural(d.today)} studied today`;
  if (d.week >= TODAY_MIN) return `${plural(d.week)} studied this week`;
  return null;
}
