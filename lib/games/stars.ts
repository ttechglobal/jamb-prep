import { MINUTE, cached, invalidate } from "@/lib/cache";
import { supabase } from "@/lib/supabase/client";

/** Stars held in each game, all its levels added up. */
export function getGameStars(): Promise<Record<string, number>> {
  return cached("user:game-stars", 10 * MINUTE, async () => {
    const { data, error } = await supabase().from("game_stars").select("game_id, stars");
    if (error) throw error;
    const out: Record<string, number> = {};
    for (const r of data as { game_id: string; stars: number }[]) out[r.game_id] = (out[r.game_id] ?? 0) + r.stars;
    return out;
  });
}

/** Tells the server a level was passed. Returns the XP added (0 when those stars were already held), or null on a failure. */
export async function awardGame(gameId: string, levelId: string, stars: number): Promise<{ awarded: number } | null> {
  try {
    const { data } = await supabase().auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    const res = await fetch("/api/games/complete", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ gameId, levelId, stars }),
    });
    if (!res.ok) return null;
    invalidate("user:game-stars");
    return res.json();
  } catch {
    return null;
  }
}
