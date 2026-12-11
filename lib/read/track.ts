"use client";

import { useCallback, useEffect, useRef } from "react";
import { track } from "@/lib/analytics";

/**
 * Tells us how far into a lesson a student got, so we can see which subjects are read and where people stop.
 * Call `reach(0..1)` as they move through it. The furthest point is sent when they leave the lesson or the page,
 * and again only if they later get further. Nothing is sent for a lesson that was never reached past the start.
 */
export function useLessonStop(lesson: { id: string; subjectSlug: string; title: string }) {
  const best = useRef(0);
  const sent = useRef(0);

  const send = useCallback(() => {
    const pct = Math.round(best.current * 100);
    if (pct <= sent.current) return;
    sent.current = pct;
    void track("lesson_stop", { lesson: lesson.id, subject: lesson.subjectSlug, title: lesson.title.slice(0, 80), pct });
  }, [lesson.id, lesson.subjectSlug, lesson.title]);

  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && send();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", send);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", send);
      send();
    };
  }, [send]);

  return useCallback((fraction: number) => {
    best.current = Math.max(best.current, Math.min(1, Math.max(0, fraction)));
  }, []);
}
