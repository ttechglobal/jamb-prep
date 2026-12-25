import { MINUTE, cached } from "@/lib/cache";
import type { ExlCatalogue } from "./types";

export function getGames(): Promise<ExlCatalogue> {
  return cached("games:exl:2", 5 * MINUTE, async () => {
    const res = await fetch("/api/games");
    if (!res.ok) throw new Error("Couldn't load the games. Check your connection and try again.");
    return res.json();
  }, { persist: true });
}
