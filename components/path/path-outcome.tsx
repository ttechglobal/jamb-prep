"use client";

import Link from "next/link";
import { Trophy } from "lucide-react";
import { StarPips } from "@/components/path/path-node";
import { buttonVariants } from "@/components/ui/button";
import { PATH_ENABLED } from "@/lib/path/flag";
import type { PathReward } from "@/lib/path/types";

/** What the score means and what is next, in plain words. */
function note(stars: number) {
  if (stars === 0) return "Reach 60% in one round to finish this topic. Read the explanations, then try again.";
  if (stars === 1) return "This topic is finished. Reach 70% in one round for the second star.";
  if (stars === 2) return "Reach 80% in one round for the third star.";
  return "All three stars. We will flag it if you leave it too long.";
}

/** What a finished round did to the path: the topic's stars, or a mixed check. Renders nothing off the path. */
export function PathOutcome({ path, subjectId }: { path: PathReward | undefined; subjectId: string }) {
  const gained = path?.units.filter((u) => u.starsAfter > u.starsBefore).length ?? 0;
  if (!PATH_ENABLED || !path) return null;

  if (path.checkpoint) {
    return (
      <section aria-label="Mixed check" className="game-card mt-3 flex items-start gap-3 border-violet/40 bg-violet-soft/40 p-4">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-2xl bg-violet-soft text-violet">
          <Trophy className="size-6" />
        </span>
        <div>
          <p className="font-display text-lg font-semibold leading-tight">Mixed check done</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {gained > 0
              ? `${gained} ${gained === 1 ? "topic" : "topics"} moved up a star from these answers.`
              : "No new stars this time. Play a round on each topic to earn its stars."}
          </p>
        </div>
      </section>
    );
  }

  if (path.starsAfter === null || path.starsBefore === null || path.percent === null) return null;
  const earned = path.starsAfter > path.starsBefore;
  return (
    <section aria-label="Topic stars" className="game-card mt-3 border-gold-edge/40 bg-gold-soft/50 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-lg font-semibold leading-tight">{earned ? "Star earned!" : "Topic score"}</p>
        <StarPips count={path.starsAfter} className="[&_svg]:size-6" />
      </div>
      <p className="mt-1 font-display text-3xl leading-none font-semibold text-gold-ink">{path.percent}%</p>
      <p className="mt-1.5 text-sm text-gold-ink">{note(path.starsAfter)}</p>
      <Link href={`/path?s=${subjectId}`} className={buttonVariants({ variant: "outline", size: "lg", className: "mt-3 w-full" })}>
        Back to my path
      </Link>
    </section>
  );
}
