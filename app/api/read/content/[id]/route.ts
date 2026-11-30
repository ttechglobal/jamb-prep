import { readKeypoints } from "@/lib/read/exl";

/**
 * One Read & Learn lesson as plain data (no EXL page, no styling), for the app to show in its own look. Cached on
 * our server, at the edge and in the browser, because a published lesson rarely changes. 404 means "no data for
 * this lesson" (gone, or in a format the app cannot show), and the reader then falls back to EXL's own page.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let lesson;
  try {
    lesson = await readKeypoints(id);
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  if (!lesson) return Response.json({ error: "not found" }, { status: 404, headers: { "cache-control": "public, max-age=60, s-maxage=300" } });
  return Response.json(lesson, { headers: { "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" } });
}
