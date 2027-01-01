import { clearUserCache } from "@/lib/cache";
import { supabase } from "@/lib/supabase/client";
import type { PublicQuestion, QuestionReveal } from "@/lib/types";

/** Shorts: sets of 5 the app chooses. Rules: ../jambprep-design/shorts/SPEC.md. Answers are saved like any round's. */
export type Why = "plan" | "weak" | "missed" | "often" | null;

export const WHY_LABEL: Record<Exclude<Why, null>, string> = {
  plan: "From your study plan · this week",
  weak: "Needs practice",
  missed: "You missed this before",
  often: "Often asked",
};

export interface ShortsSet {
  sessionId: string;
  subjectId: string;
  /** A free student has met every question of this subject, so these are coming round again. */
  repeating: boolean;
  questions: { question: PublicQuestion; why: Why; saved: boolean }[];
  /** Questions answered today and yesterday, before this set. */
  today: { answered: number; right: number; yesterday: number };
}

/** Each subject has a deep shade of its colour in the app. */
export const SHORTS_BG: Record<string, string> = {
  english: "#1E3A8A",
  mathematics: "#4C1D95",
  physics: "#7C2D12",
  chemistry: "#831843",
  biology: "#14532D",
  economics: "#134E4A",
  government: "#312E81",
  literature: "#581C87",
  commerce: "#164E63",
  accounting: "#365314",
  crk: "#713F12",
};

export const MASCOT = {
  cheering: "/mascot/cheering.webp",
  encouraging: "/mascot/encouraging.webp",
  thinking: "/mascot/thinking.webp",
  waving: "/mascot/waving.webp",
} as const;

const MESSAGES: Record<string, string> = {
  rate_limited: "You're going very fast. Wait a minute and try again.",
  no_questions: "There are no questions for this subject yet. Try again for another one.",
  onboarding_required: "Finish setting up your subjects first.",
  saved_full: "Your saved list is full. Remove some to save more.",
};

export class ShortsError extends Error {
  constructor(readonly code: string) {
    super(MESSAGES[code] ?? "Something went wrong. Check your connection and try again.");
  }
}

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(name, args);
  if (error) throw new ShortsError(error.message);
  return data as T;
}

/** With no subject the database chooses: never the last one, weaker ones more often. */
export const nextSet = (subjectId?: string) => rpc<ShortsSet>("shorts_next", subjectId ? { p_subject: subjectId } : undefined);
export const skipQuestion = (sessionId: string, questionId: string) => rpc<QuestionReveal>("shorts_skip", { p_session_id: sessionId, p_question_id: questionId });
export const toggleSaved = (questionId: string) => rpc<boolean>("toggle_saved_question", { p_question_id: questionId });
export const savedQuestions = () => rpc<{ question: PublicQuestion; reveal: QuestionReveal | null }[]>("saved_question_list");
export const shareCode = (questionId: string) => rpc<string>("share_question", { p_question_id: questionId });
export const sharedQuestion = (code: string) => rpc<PublicQuestion | null>("shared_question", { p_code: code });
export const sharedAnswer = (code: string) => rpc<QuestionReveal | null>("shared_answer", { p_code: code });

/** Scores what was answered and closes the set. Safe to call twice. */
export async function closeSet(sessionId: string) {
  await rpc("shorts_close", { p_session_id: sessionId });
  clearUserCache();
}
