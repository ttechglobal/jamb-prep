/**
 * Copies kept on the device so a signed-in student can open the app with no internet: who they are, their
 * last Progress and Ranks. Each copy is filed under the student's id and removed when they sign out.
 * Rules: ../jambprep-design/offline-web/SPEC.md.
 */
const PREFIX = "jp:saved:";
/** With a copy in hand, a slow network is not waited for longer than this. */
const PATIENCE = 2500;

/** Whoever is signed in on this device, read without asking the network. */
function storedUser(): { id?: string; is_anonymous?: boolean } | null {
  try {
    const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split(".")[0];
    const raw = localStorage.getItem(`sb-${ref}-auth-token`);
    return raw ? ((JSON.parse(raw) as { user?: { id?: string; is_anonymous?: boolean } }).user ?? null) : null;
  } catch {
    return null;
  }
}

export const storedUserId = () => storedUser()?.id ?? null;

/** A registered student is still signed in here, whether or not the server can be reached. */
export const storedMember = () => !!storedUserId() && !storedUser()?.is_anonymous;

export function readSaved<T>(name: string): { at: number; value: T } | null {
  const user = storedUserId();
  if (!user) return null;
  try {
    const raw = localStorage.getItem(`${PREFIX}${user}:${name}`);
    return raw ? (JSON.parse(raw) as { at: number; value: T }) : null;
  } catch {
    return null;
  }
}

export function writeSaved(name: string, value: unknown) {
  const user = storedUserId();
  if (!user) return;
  try {
    localStorage.setItem(`${PREFIX}${user}:${name}`, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // Storage full or blocked: the app still works online.
  }
}

export function clearSaved() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  } catch {}
}

/** Which names are being answered from an old copy right now, so a screen can say when it was saved. */
const old = new Map<string, number>();
const listeners = new Set<() => void>();
export const watchOld = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const oldSince = (name: string) => old.get(name) ?? null;

function mark(name: string, at: number | null) {
  if (at === null ? !old.delete(name) : old.get(name) === at) return;
  if (at !== null) old.set(name, at);
  listeners.forEach((fn) => fn());
}

/** Loads fresh and keeps a copy. With no internet, or none that answers, the kept copy is given instead. */
export async function remembered<T>(name: string, load: () => Promise<T>): Promise<T> {
  const kept = readSaved<T>(name);
  const fallBack = () => {
    mark(name, kept!.at);
    return kept!.value;
  };
  if (kept && !navigator.onLine) return fallBack();

  const fresh = load().then((value) => {
    writeSaved(name, value);
    mark(name, null);
    return value;
  });
  if (!kept) return fresh;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallBack()), PATIENCE);
  });
  return Promise.race([fresh.catch(fallBack), slow]).finally(() => clearTimeout(timer));
}
