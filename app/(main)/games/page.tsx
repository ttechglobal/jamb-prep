"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { InviteCard } from "@/components/practice/invite-card";
import { GamesLoading } from "@/components/games/games-loading";
import { WorldSky, worldColours } from "@/components/games/world-sky";
import { StudyTabs } from "@/components/study/study-tabs";
import { useGames } from "@/hooks/use-games";
import { useAppState } from "@/lib/app-state";
import { getGameStars } from "@/lib/games/stars";
import { worldFor } from "@/lib/games/worlds";

/** One world for each of the student's subjects that has games. */
export default function GamesPage() {
  const { data, failed, retry } = useGames();
  const { profile } = useAppState();
  const [stars, setStars] = useState<Record<string, number>>({});
  useEffect(() => {
    let live = true;
    // Without them the cards still work; only the star count is missing.
    getGameStars().then((s) => live && setStars(s), () => {});
    return () => {
      live = false;
    };
  }, []);
  const worlds = (profile?.subjectIds ?? [])
    .map((id) => {
      const games = data?.games.filter((g) => g.subject === id) ?? [];
      return { id, count: games.length, won: games.reduce((n, g) => n + Math.min(stars[g.id] ?? 0, g.levels * 3), 0) };
    })
    .filter((w) => w.count > 0);

  return (
    <div className="mx-auto max-w-xl">
      <StudyTabs active="games" />
      <header className="mb-4">
        <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">Games</h1>
        <p className="mt-0.5 text-muted-foreground">Pick a world and play.</p>
      </header>

      {!data ? (
        <GamesLoading failed={failed} retry={retry} />
      ) : (
        <>
          {worlds.length === 0 ? <p className="game-card p-4">There are no games for your subjects yet. New ones are on the way.</p> : null}
          <ul className="grid grid-cols-2 gap-3">
            {worlds.map(({ id, count, won }) => {
              const world = worldFor(id);
              return (
                <li key={id}>
                  <Link
                    href={`/games/world/${id}`}
                    style={worldColours(world)}
                    className="game-tap relative flex h-full min-h-40 flex-col justify-end overflow-hidden rounded-3xl p-3.5 text-white shadow-[0_5px_0_rgba(0,0,0,0.25)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <WorldSky world={world} />
                    <span className="relative font-display text-xl font-semibold leading-tight">{world.name}</span>
                    <span className="relative mt-1 hidden text-sm text-white/85 sm:block">{world.tagline}</span>
                    <span className="relative mt-2.5 flex flex-wrap items-center gap-1.5 text-xs font-bold">
                      <span className="rounded-full bg-white px-3 py-1 font-display text-slate-900">
                        {count} {count === 1 ? "game" : "games"}
                      </span>
                      {won ? (
                        <span className="rounded-full bg-black/35 px-2.5 py-1">
                          <span aria-hidden>★</span> {won}
                          <span className="sr-only"> stars won</span>
                        </span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-4">
            <InviteCard />
          </div>
        </>
      )}
    </div>
  );
}
