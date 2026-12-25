import { adminDb } from "@/lib/admin/auth";
import { gameLevels, readGames } from "@/lib/games/exl";
import { isPremium } from "@/lib/premium";

/**
 * A student passed a level of a game. The caller proves who they are with their sign-in token, the game and level
 * must exist in EXL Learn, and a free account cannot claim a Premium game. The database never pays a star twice.
 */
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!token) return Response.json({ error: "sign_in" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { gameId?: unknown; levelId?: unknown; stars?: unknown } | null;
  const gameId = typeof body?.gameId === "string" ? body.gameId : "";
  const levelId = typeof body?.levelId === "string" ? body.levelId : "";
  const stars = body?.stars;
  if (typeof stars !== "number" || ![1, 2, 3].includes(stars)) return Response.json({ error: "bad_result" }, { status: 400 });

  const db = adminDb();
  const { data, error } = await db.auth.getUser(token);
  // Guests are anonymous sign-ins. XP belongs to real accounts.
  if (error || !data.user || data.user.is_anonymous) return Response.json({ error: "sign_in" }, { status: 401 });

  let game, levels;
  try {
    game = (await readGames()).games.find((g) => g.id === gameId);
    if (!game) return Response.json({ error: "unknown_game" }, { status: 404 });
    levels = await gameLevels(game.id);
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  if (!levels.includes(levelId)) return Response.json({ error: "unknown_level" }, { status: 404 });

  if (!game.free) {
    const { data: account } = await db.from("profiles").select("premium_until").eq("id", data.user.id).maybeSingle();
    if (!isPremium((account as { premium_until: string | null } | null)?.premium_until)) return Response.json({ error: "premium" }, { status: 403 });
  }

  const { data: result, error: rpcError } = await db.rpc("award_game", { p_user: data.user.id, p_game: game.id, p_level: levelId, p_stars: stars });
  if (rpcError) return Response.json({ error: "failed" }, { status: 500 });
  return Response.json(result);
}
