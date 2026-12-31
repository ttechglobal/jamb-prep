import "server-only";
import { adminCached } from "@/lib/admin/data";
import type { MockAttemptRow, MockQuestionRow } from "@/lib/admin/mock-analysis";
import type { QuizQuestion } from "@/lib/quiz/client";

export interface Paper {
  title: string;
  seconds_per_question: number;
  quiz_questions: MockQuestionRow<QuizQuestion>[];
  quiz_attempts: MockAttemptRow[];
}

/** One mock's paper and answers, in one read, kept ten minutes like the rest of the admin. */
export const mockPaper = (code: string) =>
  adminCached<Paper>(`mock-analysis:${code}`, (db) =>
    db
      .from("quizzes")
      .select("title, seconds_per_question, quiz_questions(position, subject_id, question, correct_option), quiz_attempts(subject_ids, answers, total, score, duration_sec, left_count, submitted_at)")
      .eq("code", code)
      .eq("open_to_all", true)
      .order("position", { referencedTable: "quiz_questions" })
      .single(),
  );

/** The mocks that have opened, oldest first. */
export const openedMockCodes = () =>
  adminCached<{ code: string }[]>("mock-codes", (db) => db.from("quizzes").select("code").eq("open_to_all", true).lte("opens_at", new Date().toISOString()).order("opens_at"));
