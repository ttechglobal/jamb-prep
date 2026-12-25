import { readGames } from "@/lib/games/exl";

/** The games EXL Learn has published. A failure is not cached, so the next visit tries again. */
export async function GET() {
  try {
    return Response.json(await readGames(), {
      headers: { "cache-control": "public, max-age=120, s-maxage=600, stale-while-revalidate=3600" },
    });
  } catch {
    return new Response("Games are unavailable", { status: 502 });
  }
}
