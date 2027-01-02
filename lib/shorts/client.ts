import { clearUserCache } from "@/lib/cache";
import { lostConnection } from "@/lib/offline/keep";
import { remember } from "@/lib/offline/source";
import { adopt } from "@/lib/offline/adopt";
import { isDeviceRound } from "@/lib/offline/route";
import { getRound } from "@/lib/offline/rounds";
import { storedMember } from "@/lib/offline/saved";
import { closeDeviceSet, nextDeviceSet, skipOnDevice } from "@/lib/offline/shorts";
import { sendRounds } from "@/lib/offline/upload";
import { supabase } from "@/lib/supabase/client";
import type { PublicQuestion, QuestionReveal } from "@/lib/types";

/** Shorts: sets of 5 the app chooses. Rules: ../jambprep-design/shorts/SPEC.md. Answers are saved like any round's. */
/** Why the database chose a question. Never shown: it is for the choosing, not the student. */
export type Why = "plan" | "weak" | "missed" | "often" | null;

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
};

export class ShortsError extends Error {
  constructor(readonly code: string) {
    super(MESSAGES[code] ?? "Something went wrong. Check your connection and try again.");
  }
}

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(name, args);
  if (error) throw new ShortsError(lostConnection(error) ? "offline" : error.message);
  return data as T;
}

/** The server sets met in this tab, in case one has to move to the device. */
const met = new Map<string, Parameters<typeof remember>[0]>();

/** With no subject the database chooses: never the last one, weaker ones more often. Offline the phone does. */
export async function nextSet(subjectId?: string): Promise<ShortsSet> {
  const here = () => nextDeviceSet(subjectId);
  if (!navigator.onLine && storedMember()) return here();
  try {
    const set = await rpc<ShortsSet>("shorts_next", subjectId ? { p_subject: subjectId } : undefined);
    const session = {
      id: set.sessionId,
      config: { mode: "quick_five" as const, subjectIds: [set.subjectId], count: set.questions.length, feedback: "instant" as const, shorts: true },
      status: "in_progress" as const,
      startedAt: new Date().toISOString(),
      deadlineAt: null,
      questions: set.questions.map((q, i) => ({ position: i + 1, question: q.question })),
      answers: {},
      reveals: {},
    };
    met.set(session.id, session);
    remember(session);
    return set;
  } catch (err) {
    if (err instanceof ShortsError && err.code === "offline" && storedMember()) return here();
    throw err;
  }
}

export async function skipQuestion(sessionId: string, questionId: string): Promise<QuestionReveal> {
  if (isDeviceRound(sessionId)) return skipOnDevice(sessionId, questionId);
  try {
    return await rpc<QuestionReveal>("shorts_skip", { p_session_id: sessionId, p_question_id: questionId });
  } catch (err) {
    const session = met.get(sessionId);
    if (err instanceof ShortsError && err.code === "offline" && session && (await adopt(session))) return skipOnDevice(sessionId, questionId);
    throw err;
  }
}
export const shareCode = (questionId: string) => rpc<string>("share_question", { p_question_id: questionId });
export const sharedQuestion = (code: string) => rpc<PublicQuestion | null>("shared_question", { p_code: code });
export const sharedAnswer = (code: string) => rpc<QuestionReveal | null>("shared_answer", { p_code: code });

/** Scores what was answered and closes the set. Safe to call twice. */
export async function closeSet(sessionId: string) {
  if (isDeviceRound(sessionId)) {
    const round = await getRound(sessionId);
    if (round) await closeDeviceSet(round);
    void sendRounds();
  } else {
    // Offline the server closes it when the next set is asked for.
    await rpc("shorts_close", { p_session_id: sessionId }).catch((err) => {
      if (!(err instanceof ShortsError && err.code === "offline")) throw err;
    });
  }
  clearUserCache();
}
