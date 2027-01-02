/**
 * Reading kept for use with no internet, and finishes waiting to be sent. Both are saved with the student's other
 * offline data, so they are removed at sign-out and never shown to another student.
 * Rules: ../jambprep-design/offline-web/SPEC.md.
 */
import { openBank, request } from "@/lib/offline/bank";
import { storedMember, storedUserId } from "@/lib/offline/saved";

const PATIENCE = 6000;

export const lostConnection = (err: unknown) =>
  !navigator.onLine || /fetch|network|load failed|timed out/i.test((err as { message?: string })?.message ?? "");

const store = async (mode: IDBTransactionMode) => (await openBank()).transaction("meta", mode).objectStore("meta");

async function read<T>(key: string): Promise<T | undefined> {
  const kept = (await request((await store("readonly")).get(`note:${key}`))) as { owner: string; value: T } | undefined;
  return kept && kept.owner === storedUserId() ? kept.value : undefined;
}

async function write(key: string, value: unknown) {
  await request((await store("readwrite")).put({ owner: storedUserId(), value }, `note:${key}`));
}

/** From the server, keeping a copy; from that copy when the server cannot be reached. */
export async function offlineFirst<T>(key: string, load: () => PromiseLike<T>): Promise<T> {
  if (typeof indexedDB === "undefined" || !storedMember()) return load();
  const kept = () => read<T>(key).catch(() => undefined);
  if (!navigator.onLine) {
    const copy = await kept();
    if (copy !== undefined) return copy;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const slow = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timed out")), PATIENCE);
    });
    const value = await Promise.race([load(), slow]);
    void write(key, value).catch(() => {});
    return value;
  } catch (err) {
    const copy = lostConnection(err) ? await kept() : undefined;
    if (copy !== undefined) return copy;
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Items met before, so practice offline has something to draw from. */
export async function pool<T extends { id: string }>(key: string, add: T[]) {
  if (typeof indexedDB === "undefined" || !storedMember()) return;
  const all = new Map((await read<T[]>(key))?.map((x) => [x.id, x]));
  for (const x of add) all.set(x.id, x);
  await write(key, [...all.values()]);
}

export async function fromPool<T>(key: string, count: number): Promise<T[]> {
  const all = (await read<T[]>(key).catch(() => undefined)) ?? [];
  return [...all].sort(() => Math.random() - 0.5).slice(0, count);
}

/* ---------- finishes waiting to be sent ---------- */

export interface Later {
  kind: "lesson" | "novel" | "literature";
  id: string;
  number?: number;
  correct?: number;
}

export async function sendLater(job: Later) {
  await request((await store("readwrite")).put({ owner: storedUserId(), job }, `todo:${job.kind}:${job.id}:${job.number ?? ""}`));
}

export async function waitingJobs(): Promise<{ key: IDBValidKey; job: Later }[]> {
  const range = IDBKeyRange.bound("todo:", "todo:￿");
  const [keys, values] = await Promise.all([
    request((await store("readonly")).getAllKeys(range)),
    request((await store("readonly")).getAll(range)) as Promise<{ owner: string; job: Later }[]>,
  ]);
  return values.flatMap((v, i) => (v.owner === storedUserId() ? [{ key: keys[i], job: v.job }] : []));
}

export async function jobSent(key: IDBValidKey) {
  await request((await store("readwrite")).delete(key));
}
