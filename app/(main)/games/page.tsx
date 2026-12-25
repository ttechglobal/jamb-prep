"use client";

import Link from "next/link";
import { InviteCard } from "@/components/practice/invite-card";
import { GamesLoading } from "@/components/games/games-loading";
import { WorldSky, worldColours } from "@/components/games/world-sky";
import { StudyTabs } from "@/components/study/study-tabs";
import { useGames } from "@/hooks/use-games";
import { useAppState } from "@/lib/app-state";
import { worldFor } from "@/lib/games/worlds";

/** One world for each of the student's subjects that has games. */
export default function GamesPage() {
  const { data, failed, retry } = useGames();
  const { profile } = useAppState();
  const worlds = (profile?.subjectIds ?? [])
    .map((id) => ({ id, count: data?.games.filter((g) => g.subject === id).length ?? 0 }))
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
          <ul className="grid gap-3 sm:grid-cols-2">
            {worlds.map(({ id, count }) => {
              const world = worldFor(id);
              return (
                <li key={id}>
                  <Link
                    href={`/games/world/${id}`}
                    style={worldColours(world)}
                    className="game-tap relative flex min-h-40 flex-col justify-end overflow-hidden rounded-3xl p-4 text-white shadow-[0_5px_0_rgba(0,0,0,0.25)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <WorldSky world={world} />
                    <span className="relative font-display text-2xl font-semibold leading-tight">{world.name}</span>
                    <span className="relative mt-1 text-sm text-white/85">{world.tagline}</span>
                    <span className="relative mt-3 w-max rounded-full bg-white px-4 py-1.5 font-display text-sm font-semibold text-slate-900">
                      Enter · {count} {count === 1 ? "game" : "games"}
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
