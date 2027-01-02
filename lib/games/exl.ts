import "server-only";
import { cacheLife } from "next/cache";
import { freeGames } from "@/lib/free-access";
import type { ExlCatalogue, ExlGame } from "./types";

/**
 * EXL Learn makes the games and plays them: this app lists them and shows EXL's player in a frame.
 * Whatever EXL publishes shows up here with no change in this app.
 */
const BASE = (process.env.EXL_API_BASE || "https://exllearn.vercel.app").replace(/\/$/, "");

async function list<T>(path: string): Promise<T[]> {
  const res = await fetch(`${BASE}${path}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`EXL ${res.status}`);
  return ((await res.json()) as { data: T[] }).data;
}

type RawGame = { id: string; title: string; subject: string; engine: string; summary: string; levels: number; playUrl: string; art?: string; colour?: string; group?: string };

async function games(): Promise<ExlGame[]> {
  "use cache";
  cacheLife("minutes");
  const all = await list<RawGame>("/api/v1/games");
  const total = new Map<string, number>();
  for (const g of all) total.set(g.subject, (total.get(g.subject) ?? 0) + 1);
  const seen = new Map<string, number>();
  return all.map((g) => {
    const place = seen.get(g.subject) ?? 0;
    seen.set(g.subject, place + 1);
    const free = place < freeGames(total.get(g.subject)!);
    return { id: g.id, title: g.title, subject: g.subject, engine: g.engine, summary: g.summary, levels: g.levels, url: `${BASE}${g.playUrl}`, free, art: g.art, colour: g.colour, group: g.group };
  });
}

export async function readGames(): Promise<ExlCatalogue> {
  return { games: await games() };
}

/** The ids of one game's levels. `id` must be one that `readGames` listed. */
export async function gameLevels(id: string): Promise<string[]> {
  "use cache";
  cacheLife("minutes");
  const res = await fetch(`${BASE}/api/v1/games/${encodeURIComponent(id)}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`EXL ${res.status}`);
  return ((await res.json()) as { data: { levels: { id: string }[] } }).data.levels.map((l) => l.id);
}
