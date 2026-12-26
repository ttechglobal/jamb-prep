import plan from "@/lib/community/plan-2026-27.json";
import { mockInWeek } from "@/lib/quiz/monthly";

/** The community's weeks, read from this season's plan: which quiz is current, and each subject's topic in it. */

const NAMES: Record<string, string> = {
  english: "Use of English",
  physics: "Physics",
  chemistry: "Chemistry",
  biology: "Biology",
  mathematics: "Mathematics",
  accounting: "Accounting",
  economics: "Economics",
  commerce: "Commerce",
  government: "Government",
  literature: "Literature",
  crk: "CRK",
};

export const weekCode = (week: number) => `WEEK${String(week).padStart(2, "0")}`;

/** The week running today in Lagos, or null once the weekly quizzes are over. Before the season it is week 1. */
export function thisWeek(now = new Date()) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(now);
  const week = plan.weeks[(plan.weeks.filter((w) => w.from <= today).length || 1) - 1];
  return week.subjects ? week : null;
}

/** The practice week before the season starts: one subject, one topic, and it counts for nothing. */
const WARM_UP = {
  code: "WEEK00",
  heading: "Week 0: warm-up",
  topics: [{ id: "english", name: "Use of English", topic: "Concord" }],
};

/** The quiz the community should be taking today, or null once the weekly quizzes are over. */
export function activeQuiz(now = new Date()) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(now);
  if (today < plan.weeks[0].from) return WARM_UP;
  const week = thisWeek(now);
  // A monthly mock takes the weekend, so there is no community quiz that week.
  return week && !mockInWeek(week.from) ? { code: weekCode(week.week), heading: `Week ${week.week}: ${week.dates}`, topics: weekTopics(week.week) } : null;
}

export function weekTopics(week: number) {
  const subjects = plan.weeks.find((w) => w.week === week)?.subjects as Record<string, { label: string } | undefined> | null | undefined;
  return Object.entries(subjects ?? {}).map(([id, s]) => ({ id, name: NAMES[id] ?? id, topic: s?.label ?? "" }));
}

/** What a subject covers in a week's quiz, to show before a student starts. */
export function topicFor(week: number, subjectId: string) {
  if (subjectId === "english") return "This week's English questions";
  return weekTopics(week).find((t) => t.id === subjectId)?.topic ?? null;
}
