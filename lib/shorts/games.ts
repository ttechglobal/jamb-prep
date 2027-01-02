import { playedGames } from "@/lib/games/played";
import type { ExlGame } from "@/lib/games/types";

/** The games in Shorts: one as it opens, then one after every few sets. Rules: ../jambprep-design/shorts/SPEC.md. */
export const SETS_PER_BREAK = 5;
/** The quickest kinds to pick up. */
const SIMPLE = ["match", "flip", "choose", "sort"];

/**
 * One game from the student's subjects, never the subject of the game before when there is another. Games not played
 * lately come first (then the one played longest ago), and among those the simple kinds.
 */
export function pickGame(games: ExlGame[], subjects: string[], premium: boolean): ExlGame | null {
  const seen = playedGames();
  const open = games.filter((g) => (premium || g.free) && subjects.includes(g.subject));
  const last = games.find((g) => g.id === seen.at(-1))?.subject;
  const others = open.filter((g) => g.subject !== last);
  const rank = (g: ExlGame) => (seen.includes(g.id) ? 100 + seen.indexOf(g.id) * 2 : 0) + (SIMPLE.includes(g.engine) ? 0 : 1);
  const ranked = (others.length ? others : open).map((g) => ({ g, n: rank(g), tie: Math.random() })).sort((a, b) => a.n - b.n || a.tie - b.tie);
  return ranked[0]?.g ?? null;
}
