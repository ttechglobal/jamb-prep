/**
 * What a free account gets. Premium lifts all of it. The same numbers are enforced in the database
 * (supabase/migrations/20261207000004_study_plan.sql); change both together.
 *
 * Always free: the leaderboard and the study timer.
 * Limited: practice uses a fixed, limited set of questions per subject (never tell students how many); the first
 * three topics of each subject for Subject and Timed Practice, All topics and Read; two weeks of the study plan;
 * one mock exam a month; and the first few games of each subject (see `freeGames`).
 */
export const FREE_TOPIC_LIMIT = 3;
export const FREE_MOCKS_PER_MONTH = 1;
/** How many games are free in a subject: three where there are more than three, otherwise two. */
export const freeGames = (inSubject: number) => (inSubject > 3 ? 3 : 2);

/** A path topic is free when it is in the first three of the syllabus or the first three of "most asked". */
export const isFreeUnit = (u: { syllabusRank: number; askedRank: number }, limit = FREE_TOPIC_LIMIT) =>
  Math.min(u.syllabusRank, u.askedRank) <= limit;

/** Whether the topic at this place in a subject's list (0 is the first) is free. */
export const isFreeTopicIndex = (index: number) => index < FREE_TOPIC_LIMIT;

/** The first moment of this month in Lagos (UTC+1, no daylight saving), as an ISO time. Mocks are counted from here. */
export function lagosMonthStartISO(now = new Date()): string {
  const lagos = new Date(now.getTime() + 3_600_000);
  return new Date(Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), 1) - 3_600_000).toISOString();
}

/** The name of next month in Lagos, for "your free mock comes back on 1 January". */
export function nextMonthName(now = new Date()): string {
  const lagos = new Date(now.getTime() + 3_600_000);
  return new Date(Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth() + 1, 1)).toLocaleString("en-NG", { month: "long", timeZone: "UTC" });
}
