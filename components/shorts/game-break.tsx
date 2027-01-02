"use client";

import { ChevronLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { chunky } from "@/components/shorts/parts";
import { useGameResults } from "@/hooks/use-game-results";
import { trackDaily } from "@/lib/analytics";
import { SUBJECTS } from "@/lib/catalog";
import { markPlayed } from "@/lib/games/played";
import { SHORTS_BG } from "@/lib/shorts/client";
import type { ExlGame } from "@/lib/games/types";

/** How long the game's own win screen is seen before ours comes up over it. */
const CHEER_MS = 1800;

/**
 * One level of an EXL game over the questions. It starts by itself, and the way to the questions is one tap away the
 * whole time. When the level ends the game is covered, so it cannot run on into the next one.
 */
export function GameBreak({ game, onDone, onLeave }: { game: ExlGame; onDone: () => void; onLeave: () => void }) {
  /** How the level ended, once it has. */
  const [ended, setEnded] = useState<"passed" | "failed" | null>(null);
  const [card, setCard] = useState(false);
  useEffect(() => {
    if (!ended) return;
    const show = setTimeout(() => setCard(true), CHEER_MS);
    return () => clearTimeout(show);
  }, [ended]);
  const subject = SUBJECTS.find((s) => s.id === game.subject)?.shortName;
  const frame = useRef<HTMLIFrameElement>(null);
  useGameResults(
    frame,
    game.url,
    useCallback((passed: boolean) => {
      setEnded(passed ? "passed" : "failed");
      trackDaily("shorts_game_play", {});
    }, []),
  );
  useEffect(() => {
    markPlayed(game.id);
    trackDaily("shorts_game_shown", {});
    // Taps inside the game are not ours to see, but the first one moves the focus into its frame.
    const touched = () => {
      if (document.activeElement === frame.current) trackDaily("shorts_game_play", {});
    };
    window.addEventListener("blur", touched);
    return () => window.removeEventListener("blur", touched);
  }, [game.id]);

  return (
    <section aria-label="Game" className="absolute inset-0 z-30 flex flex-col" style={{ background: game.colour ?? "#14532D" }}>
      <div className="flex shrink-0 items-center gap-1.5 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <button type="button" onClick={onLeave} aria-label="Leave Shorts" className="grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft className="size-7" aria-hidden />
        </button>
        <p className="min-w-0 flex-1 truncate font-display text-base font-semibold">{game.title}</p>
        {ended ? null : (
          <button type="button" onClick={onDone} className={chunky("quiet", "min-h-11 w-auto shrink-0 px-4 text-sm")}>
            Skip to questions
          </button>
        )}
      </div>
      <div className="relative min-h-0 flex-1">
        <iframe ref={frame} title={game.title} src={game.url} allow="autoplay" inert={!!ended} className="size-full border-0 bg-white" />
        {/* Takes every tap from the moment the level ends: the game offers its next level, and this is one level. */}
        {ended ? (
          <div className="absolute inset-0 flex flex-col justify-end">
            {card ? (
              <div className="animate-pop rounded-t-[1.625rem] px-4 pt-5 pb-[max(1.125rem,env(safe-area-inset-bottom))] text-center shadow-[0_-8px_24px_rgb(0_0_0/0.35)]" style={{ background: SHORTS_BG[game.subject] ?? "#14532D" }}>
                <p role="status" className="font-display text-2xl font-semibold">
                  {ended === "passed" ? "Level done!" : "Good try!"}
                </p>
                <p className="mt-1 mb-3.5 font-semibold">Now some {subject} questions.</p>
                <button type="button" autoFocus onClick={onDone} className={chunky("gold")}>
                  Go to questions
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
