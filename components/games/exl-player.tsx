"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { PremiumCard } from "@/components/premium/premium-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useGameResults } from "@/hooks/use-game-results";
import { useGames } from "@/hooks/use-games";
import { usePremium } from "@/hooks/use-premium";
import { markPlayed } from "@/lib/games/played";

/** One EXL game on the whole screen: our way back on top, EXL's player below. */
export function ExlPlayer({ id }: { id: string }) {
  const { data, failed, retry } = useGames();
  const premium = usePremium();
  const item = data?.games.find((x) => x.id === id);
  const frame = useRef<HTMLIFrameElement>(null);
  useGameResults(frame, item?.url);
  useEffect(() => {
    if (item) markPlayed(item.id);
  }, [item]);

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-background">
      {/* The bar takes the colour of the game's box, so it joins the game under it. */}
      <div style={item?.colour ? { background: item.colour } : undefined} className={`flex shrink-0 items-center gap-2 px-2 pt-[env(safe-area-inset-top)] ${item?.colour ? "text-white" : "border-b-2"}`}>
        <Link href={item ? `/games/world/${item.subject}` : "/games"} aria-label="Back to the games" className="grid size-12 shrink-0 place-items-center rounded-xl hover:bg-black/10">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <p className="min-w-0 truncate font-display font-semibold">{item?.title}</p>
      </div>

      {failed ? (
        <div className="p-4 text-center">
          <p>Couldn&apos;t load this. Check your connection.</p>
          <Button className="mt-3" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : !data ? (
        <div className="p-4" aria-busy="true" aria-label="Loading">
          <Skeleton className="h-64 w-full" />
        </div>
      ) : !item ? (
        <p className="p-4 text-center">This is no longer here.</p>
      ) : !premium && !item.free ? (
        <div className="mx-auto w-full max-w-md p-4">
          <PremiumCard title="This game is on Premium">
            Premium opens every game, thousands of questions and every lesson.
          </PremiumCard>
        </div>
      ) : (
        <iframe ref={frame} title={item.title} src={item.url} allow="autoplay" className="min-h-0 w-full flex-1 border-0" />
      )}
    </div>
  );
}
