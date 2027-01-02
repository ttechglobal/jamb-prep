/**
 * A round started online that loses the connection moves to the device: the saved copy of its questions has the
 * answers, so it carries on, is marked here and is uploaded later. The server's unfinished round is left as it is.
 */
import { savedQuestions } from "@/lib/offline/bank";
import { noteDeviceRound } from "@/lib/offline/route";
import { putRound, type DeviceRound } from "@/lib/offline/rounds";
import { storedUserId } from "@/lib/offline/saved";
import type { OptionKey, PracticeSession } from "@/lib/types";

/** False when it cannot be marked here: a question is not saved, or it is a path round, which only the server scores. */
export async function adopt(session: PracticeSession): Promise<boolean> {
  const owner = storedUserId();
  const { config } = session;
  if (!owner || config.unitId || config.unitIds || session.status !== "in_progress") return false;

  const saved = new Map(
    (await Promise.all([...new Set(session.questions.map((q) => q.question.subjectId))].map(savedQuestions))).flat().map((q) => [q.id, q]),
  );
  const items: DeviceRound["items"] = [];
  for (const { question } of session.questions) {
    const q = saved.get(question.id);
    if (!q) return false;
    items.push({ question, reveal: { questionId: q.id, correctOption: q.correct_option as OptionKey, solution: q.solution } });
  }

  await putRound({
    id: session.id,
    uploadId: crypto.randomUUID(),
    already: config.shorts ? Object.keys(session.answers) : undefined,
    owner,
    config,
    startedAt: new Date(session.startedAt).getTime(),
    deadlineAt: session.deadlineAt ? new Date(session.deadlineAt).getTime() : null,
    items,
    answers: { ...session.answers },
    ms: {},
    touchedAt: Date.now(),
    result: null,
    sent: false,
  });
  noteDeviceRound(session.id);
  return true;
}
