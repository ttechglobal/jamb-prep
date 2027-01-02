/** The games opened on this device, oldest first. */
const PLAYED = "jp:shorts:games";

export function playedGames(): string[] {
  try {
    return JSON.parse(localStorage.getItem(PLAYED) ?? "[]");
  } catch {
    return [];
  }
}

export function markPlayed(id: string) {
  try {
    localStorage.setItem(PLAYED, JSON.stringify([...playedGames().filter((x) => x !== id), id].slice(-40)));
  } catch {
    // Storage blocked: the same game may be offered again.
  }
}
