import type { Block, OptionKey, QuestionOption, SharedContext, Solution } from "@/lib/content/types";
import { currentSession, ensureSession, supabase } from "@/lib/supabase/client";

/** Community quizzes and mocks. Everything goes through database functions, so answers never reach the page early. */

export interface QuizInfo {
  code: string;
  kind: "weekly" | "mock";
  title: string;
  week: number | null;
  opensAt: string;
  closesAt: string;
  state: "upcoming" | "open" | "closed";
  /** A monthly mock past its own close: it can still be started, until `until`. */
  late?: boolean;
  until?: string;
  /** A monthly mock: anyone may sit it, and it is scored out of 400. */
  openToAll?: boolean;
  /** Set on a mock that uses up the free one, for a student without Premium: friends invited so far. */
  meter?: { friends: number } | null;
  secondsPerQuestion: number;
  maxSubjects: number;
  subjects: { id: string; name: string; questions: number }[];
  entrants: number;
  mine: "running" | "done" | null;
  /** Weekly quizzes are taken one subject at a time: how each started subject stands. */
  taken?: Record<string, "running" | "done">;
}

export interface QuizQuestion {
  subjectId: string;
  topicName?: string | null;
  instruction?: Block[] | null;
  context?: SharedContext | null;
  stem: Block[];
  options: QuestionOption[];
}

export interface QuizAttempt {
  deadlineAt: string;
  serverNow: string;
  subjectIds: string[];
  answers: Record<string, OptionKey>;
  questions: { position: number; question: QuizQuestion }[];
}

export interface QuizResult {
  name: string;
  correct: number;
  total: number;
  /** Out of 400, for a monthly mock. */
  score?: number | null;
  durationSec: number;
  rank: number;
  finishers: number;
  bySubject: { id: string; name: string; correct: number; total: number }[];
  /** Monthly mock: topics under 60%, weakest first. */
  weakTopics?: { subjectId: string; topic: string; correct: number; total: number }[];
  /** Why the answers are held back, or null when they are shown. */
  locked: "account" | "until_close" | null;
  closesAt: string;
  review: { position: number; question: QuizQuestion; selected: OptionKey | null; correctOption: OptionKey; solution: Solution | null }[] | null;
}

export interface LeaderRow {
  rank: number;
  name: string;
  /** The course a mock entrant wants to study, if they gave one. */
  course?: string | null;
  correct: number;
  total: number;
  score?: number | null;
  me: boolean;
}

const MESSAGES: Record<string, string> = {
  quiz_not_found: "No quiz has that code. Check it and try again.",
  quiz_not_open: "This quiz hasn't opened yet.",
  quiz_closed: "This quiz has closed.",
  invalid_name: "Your name should be 2 to 30 characters.",
  invalid_subjects: "Choose your subjects again.",
  account_required: "Create an account to take this quiz.",
  plan_required: "Build your study plan first.",
  premium_required: "This quiz is on Premium.",
  mock_used: "You have used your free mock.",
};

export const cleanQuizCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(name, args);
  if (!error) return data as T;
  throw new Error(MESSAGES[error.message] ?? "Something went wrong. Check your connection and try again.");
}

export type QuizAccess = "ok" | "account_required" | "plan_required" | "premium_required" | "mock_used";

/** Whether this student may start: a weekly quiz needs a study plan, then Premium; a monthly mock needs nothing until the free one is used. */
export const quizAccess = (code: string) => rpc<QuizAccess>("quiz_access", { p_code: code });

export const quizInfo = (code: string) => rpc<QuizInfo>("quiz_info", { p_code: code });

export async function startQuiz(code: string, name: string, subjectIds: string[]) {
  await ensureSession();
  return rpc<QuizAttempt>("quiz_start", { p_code: code, p_name: name, p_subject_ids: subjectIds });
}

/** Shown under the name on a mock board. Best effort: it never holds up the paper. */
export const setQuizCourse = async (code: string, course: string) => {
  await supabase().rpc("quiz_set_course", { p_code: code, p_course: course });
};

/** Counts a time the student left the paper (1), or reads the count (0). Null when it was never counted. */
export const quizLeave = (code: string, add: 0 | 1) => rpc<number | null>("quiz_leave", { p_code: code, p_add: add });

// `subjectId` names the sitting of a weekly quiz. A mock has one sitting and passes none.
export const saveQuiz = (code: string, answers: Record<string, OptionKey>, submit: boolean, subjectId: string | null) =>
  rpc<{ submitted: boolean }>("quiz_save", { p_code: code, p_answers: answers, p_submit: submit, p_subject: subjectId });

export async function quizResult(code: string, subjectId: string | null) {
  if (!(await currentSession())) return null;
  return rpc<QuizResult | null>("quiz_result", { p_code: code, p_subject: subjectId });
}

export const quizLeaderboard = (code: string, subjectId: string | null) => rpc<LeaderRow[]>("quiz_leaderboard", { p_code: code, p_subject: subjectId });
