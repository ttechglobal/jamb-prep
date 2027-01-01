/** Sends finished device rounds to the account through app_upload_round. Sending one twice saves it once. */
import { clearUserCache } from "@/lib/cache";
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
  mode: r.config.mode,
  feedback: r.config.feedback,
  topicId: r.config.topicId ?? null,
  planKey: r.config.planKey ?? null,
  planWeek: r.config.planWeek ?? null,
  startedAt: new Date(r.startedAt).toISOString(),
  submittedAt: new Date(r.submittedAt!).toISOString(),
  durationSec: r.config.durationSec ?? null,
  timeSpentSec: r.result!.durationSec,
  questions: r.items.map(({ question }) => ({ id: question.id, selected: r.answers[question.id] ?? null, ms: r.ms[question.id] ?? 0 })),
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
  try {
    const rounds = await listRounds(owner);
    // A timed round whose clock ran out while the app was closed is over, as it would be on the server.
    for (const r of rounds) if (!r.result && r.deadlineAt && r.deadlineAt < Date.now()) await finish(r);

    // Oldest first, so the streak builds in the right order.
    for (const r of rounds.filter((x) => x.result && !x.sent).sort((a, b) => a.submittedAt! - b.submittedAt!)) {
      if (storedUserId() !== owner) break;
      // A round taken over from the server may have been submitted there before the connection went.
      if (r.uploadId) {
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
    const done = rounds.filter((x) => x.sent).sort((a, b) => b.startedAt - a.startedAt);
    for (const r of done.slice(KEEP_SENT)) await removeRound(r.id);
  } catch {
    // Storage or network trouble: the rounds stay and are sent next time.
  }
  if (sent) {
    clearUserCache();
    window.dispatchEvent(new Event(ROUNDS_SENT));
  }
  return sent;
}
