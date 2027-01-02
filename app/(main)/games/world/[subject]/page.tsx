"use client";

import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { preconnect } from "react-dom";
import { GamesLoading } from "@/components/games/games-loading";
import { Board, GameArt, Shelves, boxColour } from "@/components/games/shelves";
import { PremiumLine } from "@/components/premium/premium-card";
import { UpsellDialog } from "@/components/premium/upsell-dialog";
import { useGames } from "@/hooks/use-games";
import { usePremium } from "@/hooks/use-premium";
import { getGameStars } from "@/lib/games/stars";
import type { ExlGame } from "@/lib/games/types";
import { shelfFor } from "@/lib/games/worlds";

/** One subject's games. The free ones come first, then the offer, then the rest. */
export default function WorldPage() {
  const { subject } = useParams<{ subject: string }>();
  const { data, failed, retry } = useGames();
  const premium = usePremium();
  const [locked, setLocked] = useState(false);
  const [stars, setStars] = useState<Record<string, number>>({});
  useEffect(() => {
    let live = true;
    // Without them the cards still work; only the star count is missing.
    getGameStars().then((s) => live && setStars(s), () => {});
    return () => {
      live = false;
    };
  }, []);
  const shelf = shelfFor(subject);
  const games = data?.games.filter((g) => g.subject === subject) ?? [];
  const free = games.filter((g) => g.free);
  const paid = games.filter((g) => !g.free);

  // Opens the connection to where games are played before one is tapped, so it starts sooner.
  const playerAt = games[0]?.url;
  useEffect(() => {
    if (playerAt) preconnect(new URL(playerAt).origin);
  }, [playerAt]);

  const box = (game: ExlGame) => {
    const open = premium || game.free;
    const won = Math.min(stars[game.id] ?? 0, game.levels * 3);
    const inner = (
      <>
        <span className="relative grid size-12 shrink-0 place-items-center rounded-xl bg-black/20">
          <GameArt game={game} className="size-10" />
          {open ? null : (
            <span aria-hidden className="absolute -right-1.5 -bottom-1.5 grid size-6 place-items-center rounded-full bg-gold text-gold-ink">
              <Lock className="size-3.5" />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-display text-[clamp(13px,3.6vw,15px)] leading-[1.15] font-bold">{game.title}</span>
          <span className="block text-[12.5px] font-bold">
            {won ? (
              <>
                <span aria-hidden className="text-[#ffd23f]">★</span> {won} of {game.levels * 3}
                <span className="sr-only"> stars</span>
              </>
            ) : (
              `${game.levels} ${game.levels === 1 ? "level" : "levels"}`
            )}
          </span>
        </span>
      </>
    );
    const cls = "g-box flex h-[78px] w-[calc(100%-9px)] items-center gap-1.5 px-1.5 text-left";
    const style = boxColour(game.colour ?? shelf.colour);
    return (
      <li key={game.id} className="px-0.5 pt-2.5">
        {open ? (
          <Link href={`/games/exl/${game.id}`} style={style} className={cls}>
            {inner}
          </Link>
        ) : (
          <button type="button" style={style} className={cls} aria-label={`${game.title}, on Premium`} onClick={() => setLocked(true)}>
            {inner}
          </button>
        )}
      </li>
    );
  };

  /** The boxes under their topic headings, in the order the games come. */
  const onShelves = (list: ExlGame[]) =>
    [...new Set(list.map((g) => g.group ?? ""))].map((group) => (
      <section key={group || "all"} aria-label={group || shelf.label}>
        {group ? <h2 className="mb-1 text-lg font-bold">{group}</h2> : null}
        <Shelves row={106} className="grid-cols-2">
          {list.filter((g) => (g.group ?? "") === group).map(box)}
        </Shelves>
      </section>
    ));

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-3">
      <header className="flex items-center gap-3">
        <Link href="/games" aria-label="All subjects" className="grid size-11 shrink-0 place-items-center rounded-full border-2 bg-card">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <h1 className="min-w-0 truncate text-3xl font-semibold leading-tight">{shelf.label}</h1>
      </header>

      {!data ? (
        <GamesLoading failed={failed} retry={retry} />
      ) : games.length === 0 ? (
        <p className="game-card p-4">There are no games for this subject yet.</p>
      ) : (
        <>
          <Board>{onShelves(premium ? games : free)}</Board>
          {!premium && paid.length > 0 ? (
            <>
              <PremiumLine>Get Premium to play more games</PremiumLine>
              <Board>{onShelves(paid)}</Board>
            </>
          ) : null}
        </>
      )}
      <UpsellDialog open={locked} onClose={() => setLocked(false)} what="This game" />
    </div>
  );
}
