import type { CSSProperties, ReactNode } from "react";
import type { ExlGame } from "@/lib/games/types";
import { engineFor } from "@/lib/games/worlds";
import { cn } from "@/lib/utils";

export const boxColour = (colour: string) => ({ "--box": colour }) as CSSProperties;

/** Shelves behind rows of boxes. Every row is `row` pixels tall, so they line up however many boxes fit across. */
export function Shelves({ row, className, children }: { row: number; className?: string; children: ReactNode }) {
  return (
    <ul className={cn("g-shelves -mx-4 grid px-3.5", className)} style={{ "--row": `${row}px`, gridAutoRows: row } as CSSProperties}>
      {children}
    </ul>
  );
}

/** The cream board the shelves stand on, the same in light and dark. */
export const Board = ({ children }: { children: ReactNode }) => <div className="flex flex-col gap-4 overflow-hidden rounded-3xl bg-[#fdeccb] px-4 py-4 text-[#1d1940]">{children}</div>;

/** A game's own picture, as EXL draws it; its kind's sign when EXL sends none. */
export function GameArt({ game, className }: { game: ExlGame; className?: string }) {
  return game.art ? (
    // A picture made of a few shapes, carried in the games list: nothing to optimise or fetch.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(game.art)}`} alt="" className={className} />
  ) : (
    <span aria-hidden className={cn("grid place-items-center text-3xl", className)}>
      {engineFor(game.engine).icon}
    </span>
  );
}
