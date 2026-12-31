/**
 * The admin's two filters: the exam year and how far back to look. Exam year 2027 runs from 1 August 2026 to
 * 31 July 2027 (Lagos). The database works out the same thing in private.admin_window.
 */
export const FIRST_SEASON = 2027;
export const RANGES = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "all", label: "Whole year" },
] as const;
export type Range = (typeof RANGES)[number]["id"];

export type WindowParams = Promise<{ year?: string; range?: string }>;

export function currentSeason(now = new Date()) {
  const [year, month] = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit" }).format(now).split("-").map(Number);
  return month >= 8 ? year + 1 : year;
}

export const seasons = () => Array.from({ length: currentSeason() - FIRST_SEASON + 1 }, (_, i) => FIRST_SEASON + i);

/** The year and range last picked, kept in the browser so they hold from page to page. Written by WindowNav. */
export const YEAR_COOKIE = "jp_admin_year";
export const RANGE_COOKIE = "jp_admin_range";

/** A year that has ended has no "today", so it is always shown whole. */
export function readWindow(params: { year?: string; range?: string }, fallback: Range) {
  const current = currentSeason();
  const season = seasons().includes(Number(params.year)) ? Number(params.year) : current;
  const range: Range = season < current ? "all" : (RANGES.find((r) => r.id === params.range)?.id ?? fallback);
  return { season, range, current: season === current };
}

export type Window = ReturnType<typeof readWindow>;

/** "in the last 7 days", or "in 2027" for the whole year. */
export const inWindow = (w: Window) => (w.range === "all" ? `in ${w.season}` : w.range === "today" ? "today" : `in the last ${w.range === "7d" ? 7 : 30} days`);

/** What the period before is called, beside its number. */
export const beforeWindow = (w: Window) => (w.range === "today" ? "Yesterday" : w.range === "7d" ? "7 days before" : "30 days before");

export const windowArgs = (w: Window) => ({ p_season: w.season, p_range: w.range });
