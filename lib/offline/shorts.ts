/**
 * Shorts with no internet: sets of 5 from the saved subjects, turning through them. Only what was answered counts,
 * as on the server (shorts_finish). Rules: ../jambprep-design/shorts/SPEC.md and offline-web/SPEC.md.
 */
import { SUBJECTS } from "@/lib/catalog";
import { savedSubjects } from "@/lib/offline/bank";
import { finish, startRound } from "@/lib/offline/engine";
import { getRound, listRounds, putRound, removeRound, type DeviceRound } from "@/lib/offline/rounds";
import { readSaved, storedUserId, writeSaved } from "@/lib/offline/saved";
import type { QuestionReveal } from "@/lib/types";

const LAST = "shorts-last";

export async function closeDeviceSet(round: DeviceRound) {
  if (round.result) return;
  // A set taken over from the server keeps its shape; the upload leaves out what the server already has.
  const answered = round.items.filter((x) => round.answers[x.question.id]);
  if (!answered.length) return removeRound(round.id);
  round.items = answered;
  round.config = { ...round.config, count: answered.length };
  await finish(round);
}

async function closeOpenSets() {
  const owner = storedUserId();
  if (!owner) return;
  for (const r of await listRounds(owner)) if (r.config.shorts && !r.result) await closeDeviceSet(r);
}

export async function nextDeviceSet(subjectId?: string) {
  await closeOpenSets();
  const saved = (await savedSubjects()).filter((s) => s.complete).map((s) => s.subjectId);
  const order = SUBJECTS.map((s) => s.id).filter((id) => saved.includes(id));
  if (!order.length) throw new Error("Connect to the internet once to save your subjects.");
  const last = readSaved<string>(LAST)?.value;
  const subject = subjectId && saved.includes(subjectId) ? subjectId : order[(order.indexOf(last ?? "") + 1) % order.length];

  const session = await startRound({ mode: "quick_five", subjectIds: [subject], count: 5, feedback: "instant" });
  const round = (await getRound(session.id))!;
  await putRound({ ...round, config: { ...round.config, shorts: true } });
  writeSaved(LAST, subject);
  return {
    sessionId: session.id,
    subjectId: subject,
    repeating: false,
    questions: session.questions.map((q) => ({ question: q.question, why: null, saved: false })),
    today: { answered: 0, right: 0, yesterday: 0 },
  };
}

export async function skipOnDevice(sessionId: string, questionId: string): Promise<QuestionReveal> {
  const item = (await getRound(sessionId))?.items.find((x) => x.question.id === questionId);
  if (!item) throw new Error("That question is no longer on this phone.");
  return item.reveal;
}
