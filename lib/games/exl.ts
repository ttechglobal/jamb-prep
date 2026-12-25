import "server-only";
import { cacheLife } from "next/cache";
import { FREE_GAMES_PER_SUBJECT } from "@/lib/free-access";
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

type RawGame = { id: string; title: string; subject: string; summary: string; levels: number; playUrl: string };

async function games(): Promise<ExlGame[]> {
  "use cache";
  cacheLife("minutes");
  const seen = new Map<string, number>();
  return (await list<RawGame>("/api/v1/games")).map((g) => {
    const place = seen.get(g.subject) ?? 0;
    seen.set(g.subject, place + 1);
    return { id: g.id, title: g.title, subject: g.subject, summary: g.summary, levels: g.levels, url: `${BASE}${g.playUrl}`, free: place < FREE_GAMES_PER_SUBJECT };
  });
}

export async function readGames(): Promise<ExlCatalogue> {
  return { games: await games() };
}
