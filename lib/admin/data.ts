import "server-only";
import { unstable_cache } from "next/cache";
import { adminDb } from "@/lib/admin/auth";

/**
 * What the admin pages read, kept for ten minutes so moving between pages (or opening the admin again and
 * again) does not query the database each time. Refresh, and anything saved from the admin, clears it.
 */
export const ADMIN_TAG = "admin";
const KEEP_SECONDS = 10 * 60;
/** Raise this when the shape of a cached answer changes, so a new deploy never reads an old one. */
const SHAPE = "2";

export interface Cached<T> {
  data: T;
  /** When it was read from the database. */
  at: string;
}

/** Null when the database could not be read. Failures are never kept. Only call this behind the admin gate. */
export async function adminCached<T>(key: string, load: (db: ReturnType<typeof adminDb>) => PromiseLike<{ data: unknown; error: unknown }>): Promise<Cached<T> | null> {
  // The ten-minute slot is part of the key. Expiry by age alone would hand out the old answer once more, however old.
  const slot = Math.floor(Date.now() / (KEEP_SECONDS * 1000));
  const read = unstable_cache(
    async () => {
      const { data, error } = await load(adminDb());
      if (error || !data) throw new Error(`admin read failed: ${key}`);
      return { data: data as T, at: new Date().toISOString() };
    },
    ["admin", SHAPE, key, String(slot)],
    { tags: [ADMIN_TAG], revalidate: KEEP_SECONDS },
  );
  return read().catch(() => null);
}

export const adminRpc = <T>(fn: string, args: Record<string, number | string> = {}) => adminCached<T>(`${fn}:${JSON.stringify(args)}`, (db) => db.rpc(fn, args));
