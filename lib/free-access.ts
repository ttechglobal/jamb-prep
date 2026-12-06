/**
 * What a free account gets. Premium lifts all of it. The same numbers are enforced in the database
 * (supabase/migrations/20261201000003_free_limits.sql); change both together.
 *
 * Always free: Quick Five, games, the leaderboard and the study timer.
 * Limited: the first five topics of each subject (in syllabus order) for the study path, Subject and Timed
 * Practice and Read, and one mock exam a month.
 */
export const FREE_TOPIC_LIMIT = 5;
export const FREE_MOCKS_PER_MONTH = 1;

/** A path topic is free when it is in the first five of the syllabus or the first five of "most asked". */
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
