import "server-only";
import type { AdminQuestion } from "@/components/admin/question-card";
import { adminRpc } from "@/lib/admin/data";
import { windowArgs, type Window } from "@/lib/admin/window";
import type { Topic } from "@/lib/types";

export interface Marked {
  id: string;
  name: string;
  people: number;
  marked: number;
  correct: number;
}

export interface QuestionsPage {
  subjects: (Marked & { chose: number })[];
  weak: (Marked & { subject: string })[];
  reports: { id: string; at: string; note: string | null; question: AdminQuestion }[];
  /** Doubtful answer keys not yet looked at, the most answered first. */
  suspect: AdminQuestion[];
  checked: number;
  topics: Topic[];
}

/** One read shared by the Questions tabs. */
export const questionsPage = (w: Window) => adminRpc<QuestionsPage>("admin_questions_page", windowArgs(w));
