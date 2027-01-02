/** Sends finished device rounds to the account through app_upload_round. Sending one twice saves it once. */
import { clearUserCache } from "@/lib/cache";
import { finishLiteraturePart } from "@/lib/literature/client";
import { finishNovelChapter } from "@/lib/novel/client";
import { jobSent, waitingJobs } from "@/lib/offline/keep";
import { closeDeviceSet } from "@/lib/offline/shorts";
import { awardRead } from "@/lib/read/client";
import { finish } from "@/lib/offline/engine";
import { listRounds, putRound, removeRound, type DeviceRound } from "@/lib/offline/rounds";
import { storedMember, storedUserId } from "@/lib/offline/saved";
import { supabase } from "@/lib/supabase/client";

/** Told to the app so XP, streak and Progress are read again. */
export const ROUNDS_SENT = "jp:rounds-sent";
/** Sent rounds still kept, so their answers can be looked at again. */
const KEEP_SENT = 5;

/** Finished rounds not on the account yet. */
export async function waitingRounds(): Promise<number> {
  const owner = storedUserId();
  if (!owner || typeof indexedDB === "undefined") return 0;
  return (await listRounds(owner)).filter((r) => r.result && !r.sent).length;
}

const asUpload = (r: DeviceRound) => ({
  id: r.uploadId ?? r.id,
  source: "web",
  shorts: !!r.config.shorts,
  mode: r.config.mode,
  feedback: r.config.feedback,
  topicId: r.config.topicId ?? null,
  planKey: r.config.planKey ?? null,
  planWeek: r.config.planWeek ?? null,
  startedAt: new Date(r.startedAt).toISOString(),
  submittedAt: new Date(r.submittedAt!).toISOString(),
  durationSec: r.config.durationSec ?? null,
  timeSpentSec: r.result!.durationSec,
  questions: r.items.filter(({ question }) => !r.already?.includes(question.id)).map(({ question }) => ({ id: question.id, selected: r.answers[question.id] ?? null, ms: r.ms[question.id] ?? 0 })),
});

let running: Promise<number> | null = null;

/** Returns how many were sent. */
export function sendRounds(): Promise<number> {
  running ??= send().finally(() => {
    running = null;
  });
  return running;
}

async function send() {
  const owner = storedUserId();
  if (!owner || !storedMember() || !navigator.onLine || typeof indexedDB === "undefined") return 0;
  let sent = 0;
  let xp = false;
  try {
    const rounds = await listRounds(owner);
    // A timed round whose clock ran out while the app was closed is over, as it would be on the server.
    for (const r of rounds) if (!r.result && r.deadlineAt && r.deadlineAt < Date.now()) await finish(r);
    // A Shorts set left part way an hour ago is not being played any more.
    for (const r of rounds) if (!r.result && r.config.shorts && r.touchedAt < Date.now() - 3_600_000) await closeDeviceSet(r);

    // Oldest first, so the streak builds in the right order.
    for (const r of rounds.filter((x) => x.result && !x.sent).sort((a, b) => a.submittedAt! - b.submittedAt!)) {
      if (storedUserId() !== owner) break;
      // A Shorts set taken over from the server sends only what the server does not have, which it scores itself.
      if (r.already && r.items.every((x) => r.already!.includes(x.question.id))) {
        await putRound({ ...r, sent: true });
        continue;
      }
      // A round taken over from the server may have been submitted there before the connection went.
      if (r.uploadId && !r.already) {
        const { data: original, error: unread } = await supabase().from("practice_sessions").select("status").eq("id", r.id).maybeSingle();
        if (unread) break;
        if (original && original.status !== "in_progress") {
          await putRound({ ...r, sent: true });
          continue;
        }
      }
      const { error } = await supabase().rpc("app_upload_round", { p_round: asUpload(r) });
      // Saved, already saved, or never savable: either way it is not sent again. An error is tried again later.
      if (error) break;
      await putRound({ ...r, sent: true });
      sent += 1;
    }
    // Lessons, chapters and parts finished offline. One that does not go is tried again next time.
    for (const { key, job } of await waitingJobs()) {
      const r =
        job.kind === "lesson"
          ? await awardRead(job.id)
          : job.kind === "novel"
            ? await finishNovelChapter(job.number!, job.correct!)
            : await finishLiteraturePart(job.id, job.number!, job.correct!);
      if (!r || r.queued) continue;
      await jobSent(key);
      xp ||= r.awarded > 0;
    }
    const done = rounds.filter((x) => x.sent).sort((a, b) => b.startedAt - a.startedAt);
    for (const r of done.slice(KEEP_SENT)) await removeRound(r.id);
  } catch {
    // Storage or network trouble: the rounds stay and are sent next time.
  }
  if (sent || xp) {
    clearUserCache();
    window.dispatchEvent(new Event(ROUNDS_SENT));
  }
  return sent;
}
