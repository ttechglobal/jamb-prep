/**
 * Addresses of rounds. A round made on the device has no page on the server under its id, so it lives at
 * /round?r=<id>: a static page the service worker can keep and that needs no server to finish drawing.
 */
const KEY = "jp:device-rounds";

function ids(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

export const isDeviceRound = (id: string) => ids().includes(id);

export function noteDeviceRound(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids(), id].slice(-200)));
  } catch {}
}

export function sessionPath(id: string, page: "" | "/results" | "/review" = "", query: Record<string, string> = {}) {
  const device = isDeviceRound(id);
  const search = new URLSearchParams(device ? { r: id, ...query } : query).toString();
  return `${device ? "/round" : `/session/${id}`}${page}${search ? `?${search}` : ""}`;
}
