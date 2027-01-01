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
    const won = Math.min(stars[game.id] ?? 0, game.levels * 3);
    const inner = (
      <>
        <span style={worldColours(world)} className="relative grid h-24 place-items-center text-4xl">
          <span aria-hidden className={open ? "" : "opacity-55"}>
            {engine.icon}
          </span>
          <span aria-hidden className={`absolute right-2 bottom-2 grid size-9 place-items-center rounded-full ${open ? "bg-white text-slate-900" : "bg-gold text-gold-ink"}`}>
            {open ? <Play className="size-4 fill-current" /> : <Lock className="size-4" />}
          </span>
          {won ? (
            <span className="absolute top-2 left-2 rounded-full bg-black/35 px-2 py-0.5 text-xs font-bold text-white">
              <span aria-hidden>★</span> {won}/{game.levels * 3}
              <span className="sr-only"> stars</span>
            </span>
          ) : null}
        </span>
        <span className="flex flex-1 flex-col p-3">
          <span className="font-display text-base leading-tight font-semibold">{game.title}</span>
          <span className="mt-1 hidden text-sm leading-snug text-muted-foreground sm:line-clamp-2">{game.summary}</span>
          <span className="mt-auto pt-1.5 text-xs font-semibold text-muted-foreground">
            {engine.name} · {game.levels} {game.levels === 1 ? "level" : "levels"}
          </span>
        </span>
      </>
    );
    const cls = "game-card game-tap flex h-full w-full flex-col overflow-hidden text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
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
      <header style={worldColours(world)} className="relative overflow-hidden rounded-3xl p-3.5 pb-4 text-white">
        <WorldSky world={world} />
        <Link href="/games" className="relative inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/15 px-4 font-display text-sm font-semibold">
          <ArrowLeft className="size-4" aria-hidden /> All worlds
        </Link>
        <h1 className="relative mt-3 text-3xl font-semibold leading-tight">{world.name}</h1>
        <p className="relative mt-0.5 text-sm text-white/85">{world.tagline}</p>
      </header>

      {!data ? (
        <GamesLoading failed={failed} retry={retry} />
      ) : games.length === 0 ? (
        <p className="game-card p-4">There are no games in this world yet.</p>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3">{(premium ? games : free).map(card)}</ul>
          {!premium && paid.length > 0 ? <PremiumLine>Get Premium to play more games</PremiumLine> : null}
          {premium ? null : <ul className="grid grid-cols-2 gap-3">{paid.map(card)}</ul>}
        </>
      )}
      <UpsellDialog open={locked} onClose={() => setLocked(false)} what="This game" />
    </div>
  );
}
