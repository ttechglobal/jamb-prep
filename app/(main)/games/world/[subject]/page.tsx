"use client";

import { ArrowLeft, Lock, Play } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { preconnect } from "react-dom";
import { GamesLoading } from "@/components/games/games-loading";
import { WorldSky, worldColours } from "@/components/games/world-sky";
import { PremiumLine } from "@/components/premium/premium-card";
import { UpsellDialog } from "@/components/premium/upsell-dialog";
import { useGames } from "@/hooks/use-games";
import { usePremium } from "@/hooks/use-premium";
import { getGameStars } from "@/lib/games/stars";
import type { ExlGame } from "@/lib/games/types";
import { engineFor, worldFor } from "@/lib/games/worlds";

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
  const world = worldFor(subject);
  const games = data?.games.filter((g) => g.subject === subject) ?? [];
  const free = games.filter((g) => g.free);
  const paid = games.filter((g) => !g.free);

  // Opens the connection to where games are played before one is tapped, so it starts sooner.
  const playerAt = games[0]?.url;
  useEffect(() => {
    if (playerAt) preconnect(new URL(playerAt).origin);
  }, [playerAt]);

  const card = (game: ExlGame) => {
    const open = premium || game.free;
    const engine = engineFor(game.engine);
    const inner = (
      <>
        <span aria-hidden style={worldColours(world)} className="grid size-16 shrink-0 place-items-center rounded-2xl text-3xl">
          {engine.icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-semibold leading-tight">{game.title}</span>
          <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-muted-foreground">{game.summary}</span>
          <span className="mt-1 block text-xs font-semibold text-muted-foreground">
            {engine.name} · {game.levels} {game.levels === 1 ? "level" : "levels"}
            {stars[game.id] ? (
              <span className="ml-2 rounded-full bg-gold-soft px-2 py-0.5 text-gold-ink">
                <span aria-hidden>★</span> {Math.min(stars[game.id], game.levels * 3)} of {game.levels * 3}
                <span className="sr-only"> stars</span>
              </span>
            ) : null}
          </span>
        </span>
        <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full ${open ? "bg-primary text-primary-foreground" : "bg-gold-soft text-gold-edge"}`}>
          {open ? <Play className="size-4 fill-current" /> : <Lock className="size-4" />}
        </span>
      </>
    );
    const cls = "game-card game-tap flex w-full items-center gap-3 p-3 text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
    return (
      <li key={game.id}>
        {open ? (
          <Link href={`/games/exl/${game.id}`} className={cls}>
            {inner}
          </Link>
        ) : (
          <button type="button" className={cls} aria-label={`${game.title}, on Premium`} onClick={() => setLocked(true)}>
            {inner}
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-3">
      <header style={worldColours(world)} className="relative overflow-hidden rounded-3xl p-4 pb-5 text-white">
        <WorldSky world={world} />
        <Link href="/games" className="relative inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/15 px-4 font-display text-sm font-semibold">
          <ArrowLeft className="size-4" aria-hidden /> All worlds
        </Link>
        <h1 className="relative mt-5 text-3xl font-semibold leading-tight">{world.name}</h1>
        <p className="relative mt-0.5 text-sm text-white/85">{world.tagline}</p>
      </header>

      {!data ? (
        <GamesLoading failed={failed} retry={retry} />
      ) : games.length === 0 ? (
        <p className="game-card p-4">There are no games in this world yet.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-3">{free.map(card)}</ul>
          {!premium && paid.length > 0 ? <PremiumLine>Get Premium to play more games</PremiumLine> : null}
          <ul className="flex flex-col gap-3">{paid.map(card)}</ul>
        </>
      )}
      <UpsellDialog open={locked} onClose={() => setLocked(false)} what="This game" />
    </div>
  );
}
