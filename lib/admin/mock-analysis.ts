/** Takes a mock's answers apart for the admin reports. Totals only: who answered what is never shown. */
export interface MockQuestionRow<Q = unknown> {
  position: number;
  subject_id: string;
  question: Q & { topicName?: string | null };
  correct_option: string;
}

export interface MockAttemptRow {
  subject_ids: string[];
  answers: Record<string, string>;
  total: number;
  score: number | null;
  duration_sec: number | null;
  left_count: number | null;
  submitted_at: string | null;
}

export interface QuestionStat<Q = unknown> {
  position: number;
  subjectId: string;
  topic: string;
  question: Q;
  key: string;
  sat: number;
  right: number;
  blank: number;
  /** How many chose each option. */
  picks: Record<string, number>;
}

/** A group of answers taken together. `chances` is every time one of its questions was put to a student. */
export interface Share {
  subjectId: string;
  topic: string;
  questions: number;
  students: number;
  right: number;
  chances: number;
}

/** Fewer than these and a figure says too little. */
export const MIN_QUESTION_STUDENTS = 8;
export const SMALL_GROUP = 15;

export const percent = (part: number, whole: number) => (whole ? Math.round((100 * part) / whole) : 0);
export const solidTopic = (t: Share) => t.questions >= 3 && t.students >= 5;
const weakestFirst = (a: Share, b: Share) => a.right / a.chances - b.right / b.chances || b.questions - a.questions;
const median = (list: number[]) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : 0);
const answered = (a: MockAttemptRow) => Object.keys(a.answers).length;

function shares<Q>(stats: QuestionStat<Q>[], key: (q: QuestionStat<Q>) => string): Share[] {
  const groups = new Map<string, QuestionStat<Q>[]>();
  for (const q of stats) groups.set(key(q), [...(groups.get(key(q)) ?? []), q]);
  return [...groups.values()]
    .map((list) => ({
      subjectId: list[0].subjectId,
      topic: list[0].topic,
      questions: list.length,
      students: list[0].sat,
      right: list.reduce((n, q) => n + q.right, 0),
      chances: list.reduce((n, q) => n + q.sat, 0),
    }))
    .sort(weakestFirst);
}

export function analyseMock<Q>(questions: MockQuestionRow<Q>[], attempts: MockAttemptRow[], secondsPerQuestion: number) {
  const done = attempts.filter((a) => a.submitted_at);
  // A paper mostly left blank says nothing about what a student knows, so subjects, topics and questions leave it out.
  const counted = done.filter((a) => answered(a) >= a.total / 2);

  const stats: QuestionStat<Q>[] = questions.flatMap((q) => {
    const sat = counted.filter((a) => a.subject_ids.includes(q.subject_id));
    if (!sat.length) return [];
    const picks: Record<string, number> = {};
    for (const a of sat) {
      const pick = a.answers[String(q.position)];
      if (pick) picks[pick] = (picks[pick] ?? 0) + 1;
    }
    return [
      {
        position: q.position,
        subjectId: q.subject_id,
        topic: q.question.topicName || "Other",
        question: q.question,
        key: q.correct_option,
        sat: sat.length,
        right: picks[q.correct_option] ?? 0,
        blank: sat.length - Object.values(picks).reduce((n, x) => n + x, 0),
        picks,
      },
    ];
  });

  return {
    started: attempts.length,
    submitted: done.length,
    counted: counted.length,
    medianScore: median(counted.map((a) => a.score ?? 0)),
    medianMinutes: Math.round(median(counted.map((a) => a.duration_sec ?? 0)) / 60),
    stopped: {
      notSubmitted: attempts.length - done.length,
      mostlyBlank: done.length - counted.length,
      underTenMinutes: done.filter((a) => (a.duration_sec ?? 0) < 600).length,
      ranOutOfTime: done.filter((a) => (a.duration_sec ?? 0) >= a.total * secondsPerQuestion - 30).length,
      leftThePage: done.filter((a) => (a.left_count ?? 0) > 0).length,
    },
    subjects: shares(stats, (q) => q.subjectId),
    topics: shares(stats, (q) => `${q.subjectId}:${q.topic}`),
    stats,
  };
}

/** The questions of one subject that most students missed. */
export const mostMissed = <Q>(stats: QuestionStat<Q>[], subjectId: string) =>
  stats
    .filter((q) => q.subjectId === subjectId && q.sat >= MIN_QUESTION_STUDENTS && q.right / q.sat < 0.5)
    .sort((a, b) => a.right / a.sat - b.right / b.sat)
    .slice(0, 5);

/** Those most left blank, when at least one in seven did. */
export const mostBlank = <Q>(stats: QuestionStat<Q>[], subjectId: string) =>
  stats
    .filter((q) => q.subjectId === subjectId && q.sat >= MIN_QUESTION_STUDENTS && q.blank / q.sat >= 0.15)
    .sort((a, b) => b.blank / b.sat - a.blank / a.sat)
    .slice(0, 3);

export interface Across extends Share {
  /** The share right on each mock, in the mocks' order. Null where it was not on the paper. */
  each: (number | null)[];
}

/** Every mock's answers added up, so a mock more students sat counts for more. */
export function acrossMocks(mocks: { subjects: Share[]; topics: Share[] }[]) {
  const add = (pick: (m: (typeof mocks)[number]) => Share[], key: (s: Share) => string): Across[] => {
    const rows = new Map<string, Across>();
    mocks.forEach((mock, i) => {
      for (const s of pick(mock)) {
        const row = rows.get(key(s)) ?? { ...s, questions: 0, students: 0, right: 0, chances: 0, each: mocks.map(() => null) };
        row.questions += s.questions;
        // Sittings, so a student who takes two mocks counts twice.
        row.students += s.students;
        row.right += s.right;
        row.chances += s.chances;
        row.each[i] = percent(s.right, s.chances);
        rows.set(key(s), row);
      }
    });
    return [...rows.values()].sort(weakestFirst);
  };
  return { subjects: add((m) => m.subjects, (s) => s.subjectId), topics: add((m) => m.topics, (s) => `${s.subjectId}:${s.topic}`) };
}
