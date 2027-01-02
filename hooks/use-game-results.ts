"use client";

import { type RefObject, useEffect, useRef } from "react";
import { toast } from "sonner";
import { useAppState } from "@/lib/app-state";
import { awardGame } from "@/lib/games/stars";

type Result = { source?: string; type?: string; gameId?: unknown; levelId?: unknown; stars?: unknown; passed?: unknown };

/** Listens to the game in `frame` and saves each level passed: XP on the account, and the stars on the card. */
export function useGameResults(frame: RefObject<HTMLIFrameElement | null>, url: string | undefined, onLevel?: (passed: boolean) => void) {
  const { isGuest, progress, setProgress } = useAppState();
  // Several levels can be passed in one sitting, so each award adds to the newest total.
  const latest = useRef(progress);
  useEffect(() => {
    latest.current = progress;
  }, [progress]);

  useEffect(() => {
    if (!url) return;
    const origin = new URL(url).origin;
    function onMessage(e: MessageEvent) {
      // Only the game this screen opened is believed.
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      const m = e.data as Result | null;
      if (m?.source !== "exl-game" || m.type !== "level") return;
      onLevel?.(m.passed === true);
      if (isGuest || m.passed !== true) return;
      if (typeof m.gameId !== "string" || typeof m.levelId !== "string" || typeof m.stars !== "number") return;
      awardGame(m.gameId, m.levelId, m.stars).then((r) => {
        if (!r || r.awarded <= 0) return;
        latest.current = { ...latest.current, xp: latest.current.xp + r.awarded };
        setProgress(latest.current);
        toast.success(`+${r.awarded} XP saved`, { position: "top-center" });
      });
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [url, isGuest, setProgress, frame, onLevel]);
}
