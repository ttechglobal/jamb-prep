"use client";

import Link from "next/link";
import { Trophy } from "lucide-react";
import { useEffect } from "react";
import { StarPips } from "@/components/path/path-node";
import { buttonVariants } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import { PATH_ENABLED } from "@/lib/path/flag";
import type { PathReward } from "@/lib/path/types";

/** What the score means and what is next, in plain words. */
function note(stars: number, rounds: number, percent: number) {
  if (rounds < 3) {
    const left = 3 - rounds;
    return `Round ${rounds} of 3. ${percent}% so far. Play ${left} more ${left === 1 ? "round" : "rounds"} on this topic and your stars come from your score across the three.`;
  }
  if (stars === 0) return `${percent}% across your last three rounds. Read the explanations, then play another round. Your score rolls forward, and 50% earns the first star.`;
  if (stars === 1) return `${percent}% across your last three rounds. Reach 70% for the second star, which moves you on to the next topic.`;
  if (stars === 2) return `${percent}% across your last three rounds. This topic is done. Reach 90% for the third star.`;
  return `${percent}% across your last three rounds. This topic is locked in. We will flag it if you leave it too long.`;
}

/** What a finished round did to the path: the topic's stars, or a mixed check. Renders nothing off the path. */
export function PathOutcome({ path, subjectId }: { path: PathReward | undefined; subjectId: string }) {
  const gained = path?.units.filter((u) => u.starsAfter > u.starsBefore).length ?? 0;
  useEffect(() => {
    if (gained > 0) void track("path_star_earned", { subject: subjectId, count: gained });
  }, [gained, subjectId]);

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
              : "A mixed check is not one of a topic's three rounds. Play rounds on each topic to earn its stars."}
          </p>
        </div>
      </section>
    );
  }

  if (path.starsAfter === null || path.starsBefore === null || path.rounds === null || path.percent === null) return null;
  const earned = path.starsAfter > path.starsBefore;
  return (
    <section aria-label="Topic stars" className="game-card mt-3 border-gold-edge/40 bg-gold-soft/50 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-lg font-semibold leading-tight">{earned ? "Star earned!" : path.rounds < 3 ? `Round ${path.rounds} of 3` : "Topic score"}</p>
        <StarPips count={path.starsAfter} className="[&_svg]:size-6" />
      </div>
      <p className="mt-1 font-display text-3xl leading-none font-semibold text-gold-ink">{path.percent}%</p>
      <p className="mt-1.5 text-sm text-gold-ink">{note(path.starsAfter, path.rounds, path.percent)}</p>
      <Link href={`/path?s=${subjectId}`} className={buttonVariants({ variant: "outline", size: "lg", className: "mt-3 w-full" })}>
        Back to my path
      </Link>
    </section>
  );
}
