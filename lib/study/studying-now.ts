import { useEffect, useState } from "react";
import { MINUTE, cached } from "@/lib/cache";
import { supabase } from "@/lib/supabase/client";

/**
 * Says hello to the server and gets back how many students are in the app. The answer is kept for 30 minutes,
 * so this is one tiny request per student per half hour, and nothing in between.
 */
export const getStudyingNow = () =>
  cached("studying-now", 30 * MINUTE, async () => {
    const { data, error } = await supabase().rpc("presence_ping");
    if (error) throw new Error("presence_failed");
    return data as number;
  });

/**
 * Keeps the student counted while the app stays open and returns the number, or null until it is known.
 * A slow check (every 5 minutes) only asks the server once the 30-minute copy has run out.
 */
export function useStudyingNow() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => getStudyingNow().then((n) => live && setCount(n)).catch(() => {});
    load();
    const timer = setInterval(load, 5 * MINUTE);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  return count;
}

export const studyingLabel = (n: number) => `${n.toLocaleString("en-NG")} ${n === 1 ? "person" : "people"} studying now`;
