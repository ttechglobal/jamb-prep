/**
 * The student's four subjects, saved on the device for offline practice. `sync_questions` sends only what the
 * account may hold (the free set, or everything on Premium) and, after the first time, only what changed.
 * Rules: ../jambprep-design/offline-web/SPEC.md.
 */
import type { Block, QuestionOption, SharedContext, Solution } from "@/lib/content/types";
import { storedUserId } from "@/lib/offline/saved";
import { supabase } from "@/lib/supabase/client";

const DB = "jp-bank";
export const MEDIA_CACHE = "jp-media-v1";
const PAGE = 500;
/** How long before a saved subject is checked for changes again. */
const STALE = 12 * 3_600_000;

export interface SavedQuestion {
  id: string;
  subject_id: string;
  topic_id: string | null;
  subtopic_id: string | null;
  context_id: string | null;
  work_id: string | null;
  work_reference: string | null;
  instruction: Block[] | null;
  stem: Block[];
  options: QuestionOption[];
  year: number | null;
  source: string | null;
  correct_option: string;
  hint: Block[] | null;
  solution: Solution | null;
  /** In the free set, so a Premium account that has lapsed may still use it offline. */
  free: boolean;
  /** From the set novel, which takes a fixed share of an English round. */
  novel?: boolean;
}

export interface SavedSubject {
  subjectId: string;
  /** "all" on Premium, otherwise "free:<hash of the ids>". When it changes the subject is downloaded again. */
  scope: string;
  cursor: { since: string; after: string } | null;
  /** True once every page has arrived at least once. */
  complete: boolean;
  checkedAt: number;
  topics: { id: string; name: string; sort_order: number }[];
  subtopics: { id: string; topic_id: string; name: string; sort_order: number }[];
  contexts: Record<string, SharedContext>;
  works: Record<string, { id: string; title: string; author: string }>;
}

interface Page {
  scope: string;
  questions: Omit<SavedQuestion, "subject_id">[];
  removed: string[];
  contexts: SharedContext[];
  works: SavedSubject["works"][string][];
  topics: SavedSubject["topics"];
  subtopics: SavedSubject["subtopics"];
  next: SavedSubject["cursor"];
  done: boolean;
}

/* ---------- the database ---------- */

let opening: Promise<IDBDatabase> | null = null;

export function openBank() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("questions", { keyPath: "id" }).createIndex("subject", "subject_id");
      request.result.createObjectStore("subjects", { keyPath: "subjectId" });
      request.result.createObjectStore("meta");
      // Rounds played on the device (lib/offline/rounds.ts).
      request.result.createObjectStore("rounds", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      reject(request.error);
    };
  });
  return opening;
}

export const request = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });

export async function savedSubjects(): Promise<SavedSubject[]> {
  const db = await openBank();
  return request(db.transaction("subjects").objectStore("subjects").getAll());
}

export async function savedQuestions(subjectId: string): Promise<SavedQuestion[]> {
  const db = await openBank();
  return request(db.transaction("questions").objectStore("questions").index("subject").getAll(subjectId));
}

async function removeSubject(subjectId: string) {
  const db = await openBank();
  const tx = db.transaction(["questions", "subjects"], "readwrite");
  const questions = tx.objectStore("questions");
  questions.index("subject").getAllKeys(subjectId).onsuccess = (e) => {
    for (const key of (e.target as IDBRequest<IDBValidKey[]>).result) questions.delete(key);
  };
  tx.objectStore("subjects").delete(subjectId);
  await finished(tx);
}

/** Rounds not yet uploaded are kept unless the student chose to drop them: they are only ever sent to their owner. */
async function empty(dropWaiting = false) {
  const db = await openBank();
  const tx = db.transaction(["questions", "subjects", "meta", "rounds"], "readwrite");
  for (const name of ["questions", "subjects", "meta"]) tx.objectStore(name).clear();
  const rounds = tx.objectStore("rounds");
  rounds.getAll().onsuccess = (e) => {
    for (const r of (e.target as IDBRequest<{ id: string; sent: boolean; result: unknown }[]>).result) {
      if (dropWaiting || r.sent || !r.result) rounds.delete(r.id);
    }
  };
  await finished(tx);
}

/** Removes everything saved. Called when the student signs out. */
export async function clearBank(dropWaiting = false) {
  if (typeof indexedDB === "undefined") return;
  try {
    await empty(dropWaiting);
    await caches?.delete(MEDIA_CACHE);
  } catch {
    // Nothing to remove, or storage is blocked.
  }
  changed();
}

/* ---------- what is happening, for the Profile screen ---------- */

const listeners = new Set<() => void>();
let saving: string | null = null;
let version = 0;

function changed(now: string | null = saving) {
  saving = now;
  version += 1;
  listeners.forEach((fn) => fn());
}
export const watchBank = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const bankVersion = () => version;
export const savingSubject = () => saving;

/* ---------- downloading ---------- */

/** Every picture named anywhere inside a question or its shared material. */
function pictures(value: unknown, found: Set<string>) {
  if (Array.isArray(value)) for (const v of value) pictures(v, found);
  else if (value && typeof value === "object") {
    const block = value as { type?: unknown; src?: unknown };
    if (block.type === "figure" && typeof block.src === "string" && !block.src.startsWith("data:")) found.add(block.src);
    for (const v of Object.values(value)) pictures(v, found);
  }
}

/** Saves the pictures not saved yet. One that fails is tried again at the next check. */
async function savePictures(record: SavedSubject) {
  const found = new Set<string>();
  pictures(await savedQuestions(record.subjectId), found);
  pictures(record.contexts, found);
  if (!found.size || typeof caches === "undefined") return;
  const cache = await caches.open(MEDIA_CACHE);
  for (const src of found) {
    const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/question-media/${src}`;
    if (!(await cache.match(url))) await cache.add(url).catch(() => {});
  }
}

async function saveSubject(subjectId: string, owner: string) {
  const db = await openBank();
  let record = (await request(db.transaction("subjects").objectStore("subjects").get(subjectId))) as SavedSubject | undefined;

  for (;;) {
    const { data, error } = await supabase().rpc("sync_questions", {
      p_subject: subjectId,
      p_since: record?.cursor?.since ?? null,
      p_after: record?.cursor?.after ?? null,
      p_limit: PAGE,
    });
    if (error) throw error;
    const page = data as Page;
    // Signed out, or someone else signed in, while this page was on its way.
    if (storedUserId() !== owner) return;

    // The student paid, or Premium ended: what they may hold is different, so start this subject again.
    if (record && record.scope !== page.scope) {
      await removeSubject(subjectId);
      record = undefined;
      continue;
    }

    record = {
      subjectId,
      scope: page.scope,
      cursor: page.next ?? record?.cursor ?? null,
      complete: page.done || (record?.complete ?? false),
      checkedAt: page.done ? Date.now() : (record?.checkedAt ?? 0),
      topics: page.topics,
      subtopics: page.subtopics,
      contexts: { ...record?.contexts, ...Object.fromEntries(page.contexts.map((c) => [c.id, c])) },
      works: { ...record?.works, ...Object.fromEntries(page.works.map((w) => [w.id, w])) },
    };
    // The page and how far it got are written together, so a dropped connection carries on from here.
    const tx = db.transaction(["questions", "subjects"], "readwrite");
    const questions = tx.objectStore("questions");
    for (const q of page.questions) questions.put({ ...q, subject_id: subjectId });
    for (const id of page.removed) questions.delete(id);
    tx.objectStore("subjects").put(record);
    await finished(tx);
    changed();
    if (page.done) break;
  }
  if (subjectId === "english") await saveNovel();
  await savePictures(record);
}

/** The novel's questions come from their own function. Without it, offline English simply has none. */
async function saveNovel() {
  const { data, error } = await supabase().rpc("web_novel_bank");
  if (error) return;
  const db = await openBank();
  const tx = db.transaction("questions", "readwrite");
  const questions = tx.objectStore("questions");
  for (const q of data as SavedQuestion[]) questions.put({ ...q, subject_id: "english" });
  await finished(tx);
}

async function run(subjectIds: string[], premium: boolean) {
  const owner = storedUserId();
  if (!owner) return;
  const db = await openBank();
  const before = await request(db.transaction("meta").objectStore("meta").get("owner"));
  if (before && before !== owner) await empty();
  await request(db.transaction("meta", "readwrite").objectStore("meta").put(owner, "owner"));

  // A subject the student no longer takes is removed.
  const have = await savedSubjects();
  for (const s of have) if (!subjectIds.includes(s.subjectId)) await removeSubject(s.subjectId);

  for (const id of subjectIds) {
    const s = have.find((x) => x.subjectId === id);
    const fresh = s?.complete && (s.scope === "all") === premium && Date.now() - s.checkedAt < STALE;
    if (fresh) continue;
    if (!navigator.onLine || storedUserId() !== owner) return;
    changed(id);
    try {
      await saveSubject(id, owner);
    } catch {
      // Dropped connection or full storage. The next visit carries on.
    } finally {
      changed(null);
    }
  }
}

/** Brings the saved subjects up to date, once at a time across every open tab. */
export async function syncBank(subjectIds: string[], premium: boolean) {
  if (typeof indexedDB === "undefined" || !navigator.onLine) return;
  // A student who has asked their phone to save data is not made to download.
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  void navigator.storage?.persist?.().catch(() => {});
  try {
    if (navigator.locks) await navigator.locks.request(DB, { ifAvailable: true }, (lock) => (lock ? run(subjectIds, premium) : undefined));
    else await run(subjectIds, premium);
  } catch {
    // Storage blocked (some private windows): the app works online as before.
  }
}
