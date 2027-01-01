import type { ExlGame } from "@/lib/games/types";

/** The game break in Shorts. Rules: ../jambprep-design/shorts/SPEC.md. */
export const SETS_PER_BREAK = 2;
const PER_BREAK = 3;
const PLAYED = "jp:shorts:games";

function played(): string[] {
  try {
    return JSON.parse(localStorage.getItem(PLAYED) ?? "[]");
  } catch {
    return [];
  }
}

export function markPlayed(id: string) {
  try {
    localStorage.setItem(PLAYED, JSON.stringify([...played().filter((x) => x !== id), id].slice(-40)));
  } catch {
    // Storage blocked: the same game may be offered again.
  }
}

/**
 * Up to 3 games. `subjects` is most wanted first: what was just practised, then the rest of the student's own.
 * Within that, games not played lately come first, and among those the one played longest ago.
 */
export function pickGames(games: ExlGame[], subjects: string[], premium: boolean): ExlGame[] {
  const seen = played();
  const rank = (g: ExlGame) => (seen.includes(g.id) ? 1000 + seen.indexOf(g.id) : 0) + subjects.indexOf(g.subject);
  return games
    .filter((g) => (premium || g.free) && subjects.includes(g.subject))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, PER_BREAK);
}
