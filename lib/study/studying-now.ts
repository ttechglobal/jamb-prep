import { useEffect, useState } from "react";
import { MINUTE, cached } from "@/lib/cache";
import { supabase } from "@/lib/supabase/client";

/**
 * Says hello to the server and gets back how many students are in the app. The answer is kept for 10 minutes,
 * so this is one tiny request per student per 10 minutes, and nothing in between.
 */
export const getStudyingNow = () =>
  cached("studying-now", 10 * MINUTE, async () => {
    const { data, error } = await supabase().rpc("presence_ping");
    if (error) throw new Error("presence_failed");
    return data as number;
  });

/**
 * Keeps the student counted while the app is on screen and returns the number, or null until it is known.
 * A hidden tab says nothing, so an app left in the background stops being counted. The server counts a student
 * for 15 minutes after their last hello.
 */
export function useStudyingNow() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      getStudyingNow().then((n) => live && setCount(n)).catch(() => {});
    };
    load();
    const timer = setInterval(load, MINUTE);
    document.addEventListener("visibilitychange", load);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  return count;
}

export const studyingLabel = (n: number) => `${n.toLocaleString("en-NG")} ${n === 1 ? "person" : "people"} studying now`;
