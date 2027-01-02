"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GamesLoading } from "@/components/games/games-loading";
import { Board, GameArt, Shelves, boxColour } from "@/components/games/shelves";
import { InviteCard } from "@/components/practice/invite-card";
import { StudyTabs } from "@/components/study/study-tabs";
import { useGames } from "@/hooks/use-games";
import { usePremium } from "@/hooks/use-premium";
import { useAppState } from "@/lib/app-state";
import { playedGames } from "@/lib/games/played";
import { getGameStars } from "@/lib/games/stars";
import type { ExlGame } from "@/lib/games/types";
import { shelfFor } from "@/lib/games/worlds";

/** One game ready to play, then a box on the shelves for each of the student's subjects that has games. */
export default function GamesPage() {
  const { data, failed, retry } = useGames();
  const { profile } = useAppState();
  const premium = usePremium();
  const [stars, setStars] = useState<Record<string, number>>({});
  // Nothing here is drawn until the games list has arrived, so the server and the phone agree.
  const [played] = useState(() => (typeof window === "undefined" ? [] : playedGames()));
  useEffect(() => {
    let live = true;
    // Without them the boxes still work; only the star counts are missing.
    getGameStars().then((s) => live && setStars(s), () => {});
    return () => {
      live = false;
    };
  }, []);

  const mine = profile?.subjectIds ?? [];
  const won = (game: ExlGame) => Math.min(stars[game.id] ?? 0, game.levels * 3);
  const shelves = mine
    .map((id) => {
      const games = data?.games.filter((g) => g.subject === id) ?? [];
      return { id, games, stars: games.reduce((n, g) => n + won(g), 0) };
    })
    .filter((s) => s.games.length > 0);
  // The game last played, if it can still be opened; otherwise the first one free to play.
  const open = shelves.flatMap((s) => s.games).filter((g) => premium || g.free);
  const last = [...played].reverse().map((id) => open.find((g) => g.id === id)).find(Boolean);
  const ready = last ?? open[0];
  const total = shelves.reduce((n, s) => n + s.stars, 0);

  return (
    <div className="mx-auto max-w-xl">
      <StudyTabs active="games" />
      <header className="mb-4">
        <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">Games</h1>
        <p className="mt-0.5 text-muted-foreground">{total ? `★ ${total} ${total === 1 ? "star" : "stars"} won` : "Play a game. Win its stars."}</p>
      </header>

      {!data ? (
        <GamesLoading failed={failed} retry={retry} />
      ) : (
        <>
          {shelves.length === 0 ? (
            <p className="game-card p-4">There are no games for your subjects yet. New ones are on the way.</p>
          ) : (
            <Board>
              {ready ? (
                <Link href={`/games/exl/${ready.id}`} className="game-tap flex items-center gap-3 rounded-[20px] bg-white p-3">
                  <span className="grid size-20 shrink-0 place-items-center rounded-2xl" style={{ background: ready.colour ?? shelfFor(ready.subject).colour }}>
                    <GameArt game={ready} className="size-16" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-[#6b6785]">{last ? "Keep playing" : "Start here"}</span>
                    <span className="block font-display text-xl leading-tight font-bold">{ready.title}</span>
                    <span className="block text-sm font-bold">{shelfFor(ready.subject).label}</span>
                  </span>
                  <span className="grid h-13 w-[4.75rem] shrink-0 place-items-center rounded-full bg-[#ffd23f] font-display text-xl font-bold">Play</span>
                </Link>
              ) : null}
              <h2 className="-mb-2 text-xl font-bold">Choose a subject</h2>
              <Shelves row={130} className="grid-cols-3">
                {shelves.map(({ id, games, stars: held }) => {
                  const shelf = shelfFor(id);
                  const borrowed = shelf.art ? undefined : games[0];
                  return (
                    <li key={id} className="px-0.5 pt-2">
                      <Link href={`/games/world/${id}`} style={boxColour(shelf.colour)} className="g-box flex h-[104px] flex-col px-2 pt-1.5">
                        <span className={`font-display leading-tight font-bold ${shelf.label.length > 9 ? "text-[clamp(13px,3.6vw,16px)]" : "text-[17px]"}`}>{shelf.label}</span>
                        <span className="text-[13px] font-bold">
                          {games.length} {games.length === 1 ? "game" : "games"}
                          {held ? <span className="text-[#ffd23f]"> ★{held}</span> : null}
                        </span>
                        {borrowed ? (
                          <GameArt game={borrowed} className="mx-auto mt-auto mb-1 h-[52px] w-[60px]" />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={`/games/art/${shelf.art}.svg`} alt="" className="mx-auto mt-auto mb-1 h-[52px] w-[60px] object-contain" />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </Shelves>
            </Board>
          )}
          <div className="mt-4">
            <InviteCard />
          </div>
        </>
      )}
    </div>
  );
}
