"use client";

import { ChevronLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { chunky } from "@/components/shorts/parts";
import { useGameResults } from "@/hooks/use-game-results";
import { trackDaily } from "@/lib/analytics";
import { markPlayed } from "@/lib/games/played";
import type { ExlGame } from "@/lib/games/types";

/** One EXL game over the questions. It starts by itself, and the way to the questions is one tap away the whole time. */
export function GameBreak({ game, onDone, onLeave }: { game: ExlGame; onDone: () => void; onLeave: () => void }) {
  /** A level has ended, so going on is the main thing to do. */
  const [ended, setEnded] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  useGameResults(
    frame,
    game.url,
    useCallback(() => {
      setEnded(true);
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
        <button type="button" onClick={onDone} className={chunky(ended ? "gold" : "quiet", "min-h-11 w-auto shrink-0 px-4 text-sm")}>
          {ended ? "Go to questions" : "Skip to questions"}
        </button>
      </div>
      <iframe ref={frame} title={game.title} src={game.url} allow="autoplay" className="min-h-0 w-full flex-1 border-0 bg-white" />
    </section>
  );
}
