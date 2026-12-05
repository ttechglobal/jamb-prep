import type { QuizQuestion, QuizResult } from "@/lib/quiz/client";
import type { PublicQuestion, SessionResult } from "@/lib/types";

/** Puts a quiz into the shapes the app's own quiz and review screens take. A quiz question is known by its position. */

export function toPublicQuestion(position: number, q: QuizQuestion): PublicQuestion {
  return {
    id: String(position),
    subjectId: q.subjectId,
    topicId: null,
    topicName: q.topicName,
    instruction: q.instruction ?? null,
    context: q.context ?? null,
    work: null,
    stem: q.stem,
    options: q.options,
  };
}

export function toSessionResult(code: string, result: QuizResult): SessionResult {
  const review = result.review ?? [];
  const subjectIds = result.bySubject.map((s) => s.id);
  return {
    sessionId: code,
    // The review screen shows subject tabs for a mock, which is what a paper of several subjects needs.
    config: { mode: subjectIds.length > 1 ? "mock" : "timed", subjectIds, count: result.total, feedback: "end" },
    total: result.total,
    answered: review.filter((r) => r.selected).length,
    correct: result.correct,
    accuracy: Math.round((result.correct / result.total) * 100),
    durationSec: result.durationSec,
    bySubject: result.bySubject.map((s) => ({ subjectId: s.id, total: s.total, correct: s.correct })),
    review: review.map((r) => ({
      question: toPublicQuestion(r.position, r.question),
      selected: r.selected,
      reveal: { questionId: String(r.position), correctOption: r.correctOption, solution: r.solution },
    })),
  };
}
