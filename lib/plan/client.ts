import { MINUTE, cached, invalidate } from "@/lib/cache";
import { SUBJECTS } from "@/lib/catalog";
import { supabase } from "@/lib/supabase/client";

/** The study plan. The database builds it, scores it and decides what is open; this only reads it. */

export interface PlanTopic {
  /** "physics:3", or "physics:revision" for a spare turn. */
  key: string;
  subjectId: string;
  label: string;
  /** The bank topics behind it, to find its lessons. */
  topicNames: string[];
  stars: 0 | 1 | 2 | 3;
  /** Every lesson on the topic is read, or none is written yet. Filled in by usePlan. */
  read: boolean;
  /** Best round so far, as a percent. Null before the first finished round. */
  best: number | null;
  /** A round still running, to continue. */
  sessionId: string | null;
  answered: number | null;
  total: number | null;
}

export interface PlanWeek {
  week: number;
  /** The Monday, as "2026-12-07". */
  from: string;
  mock: string | null;
  english: string | null;
  /** Free weeks, or any week on Premium. */
  open: boolean;
  topics: PlanTopic[];
}

export interface StudyPlan {
  firstWeek: number;
  subjectIds: string[];
  /** The profile's subjects no longer match the ones the plan was built from. */
  changed: boolean;
  coverage: { subjectId: string; percent: number }[];
  weeks: PlanWeek[];
}

export interface PlanData {
  currentWeek: number;
  daysToExam: number;
  /** The exam has started: no new tasks. */
  over: boolean;
  premium: boolean;
  premiumUntil: string | null;
  /** The profile's subjects, without English. */
  subjectIds: string[];
  /** Of those, the ones with no plan topics yet. */
  missing: string[];
  plan: StudyPlan | null;
}

const MESSAGES: Record<string, string> = {
  no_plan_subjects: "We do not have plan topics for your subjects yet.",
  plan_over: "This season's plan has ended.",
  account_required: "Create an account to build a study plan.",
};

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(name, args);
  if (error) throw new Error(MESSAGES[error.message] ?? "Couldn't load your study plan. Check your connection and try again.");
  return data as T;
}

export const getPlan = () => cached("user:plan", 5 * MINUTE, () => call<PlanData>("plan_get"));

export async function buildPlan() {
  const data = await call<PlanData>("plan_build");
  invalidate("user:plan");
  return data;
}

export const subjectName = (id: string) => SUBJECTS.find((s) => s.id === id)?.shortName ?? id;

export const topicTitle = (t: PlanTopic) => (t.key.endsWith(":revision") ? `${subjectName(t.subjectId)} revision` : t.label);

/** Finished takes both: the lesson read and a practice set passed (the first star). */
export const isDone = (t: PlanTopic) => t.stars >= 1 && t.read;
export const weekDone = (w: PlanWeek) => w.topics.length > 0 && w.topics.every(isDone);
export const weekPerfect = (w: PlanWeek) => w.topics.length > 0 && w.topics.every((t) => isDone(t) && t.stars === 3);

/** Every topic on the plan once, with its stars. Week 14 repeats earlier topics, so it adds none. */
export function planTotals(plan: StudyPlan) {
  const byKey = new Map(plan.weeks.filter((w) => w.week < 14).flatMap((w) => w.topics).map((t) => [t.key, t]));
  const all = [...byKey.values()];
  return {
    topics: all.length,
    finished: all.filter(isDone).length,
    stars: all.reduce((n, t) => n + t.stars, 0),
    maxStars: all.length * 3,
    weeksDone: plan.weeks.filter(weekDone).length,
  };
}

/** The topic line under a card: where the student has got to. */
export function topicStatus(t: PlanTopic) {
  if (t.sessionId) return `${t.answered ?? 0} of ${t.total ?? 10} answered`;
  if (isDone(t)) return t.stars < 3 ? "Finished · go for 3 stars" : "Finished";
  if (t.stars >= 1) return "Practice passed · finish reading";
  return t.best === null ? "Not started" : `Best so far: ${t.best}%`;
}

export const topicHref = (week: number, t: PlanTopic) => `/plan/topic?w=${week}&k=${encodeURIComponent(t.key)}`;

export const practiseConfig = (week: number, t: PlanTopic) => ({
  mode: "subject" as const,
  subjectIds: [t.subjectId],
  planKey: t.key,
  planWeek: week,
  count: 10,
  // Practice, not a check after each question: answers come at the end.
  feedback: "end" as const,
});

/** What to tell the student under a topic's stars. */
export function starHint(t: PlanTopic) {
  if (t.stars === 3) return "Come back now and then to keep it fresh.";
  const percent = [60, 70, 80][t.stars];
  return `Score ${percent}% in a set for ${t.stars + 1} ${t.stars === 0 ? "star" : "stars"}.`;
}
