"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { chunky } from "@/components/shorts/parts";
import { useGameResults } from "@/hooks/use-game-results";
import type { ExlGame } from "@/lib/games/types";
import { markPlayed } from "@/lib/shorts/games";

/** A few EXL games one after another, over the questions. Leaving is one tap away the whole time. */
export function GameBreak({ games, onDone }: { games: ExlGame[]; onDone: () => void }) {
  const [at, setAt] = useState(0);
  /** A level has ended in this game, so moving on is offered. */
  const [ended, setEnded] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const game = games[at];
  useGameResults(frame, game.url, useCallback(() => setEnded(true), []));
  useEffect(() => markPlayed(game.id), [game.id]);

  const more = at + 1 < games.length;

  return (
    <section aria-label="Game break" className="absolute inset-0 z-30 flex flex-col bg-[#14532D]">
      <div className="shrink-0 px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5">
        <p className="truncate text-center font-display text-base font-semibold">
          {game.title}
          {games.length > 1 ? <span className="font-sans text-xs font-bold opacity-75"> · {at + 1} of {games.length}</span> : null}
        </p>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={onDone} className={chunky(ended && !more ? "gold" : "quiet", "min-h-11 flex-1 text-sm")}>
            Back to questions
          </button>
          {ended && more ? (
            <button
              type="button"
              onClick={() => {
                setAt(at + 1);
                setEnded(false);
              }}
              className={chunky("gold", "min-h-11 flex-1 text-sm")}
            >
              Next game
            </button>
          ) : null}
        </div>
      </div>
      <iframe key={game.id} ref={frame} title={game.title} src={game.url} allow="autoplay" className="min-h-0 w-full flex-1 border-0 bg-white" />
    </section>
  );
}
