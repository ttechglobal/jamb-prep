/**
 * This season's mocks, kept here so the screens need no database call to know the dates. The second and fourth
 * weekends from January, then the second weekend of March before UTME, and each replaces that weekend's community quiz. Who may sit one is the database's call
 * (quizzes.one_free). `oneFree`: Premium takes every one; anyone else gets one free,
 * then one for every 2 friends invited. See ../jambprep-design/monthly-mock/SPEC.md.
 */
export const MONTHLY_MOCKS = [
  { code: "MOCKDEC", title: "December mock", opens: "2026-12-26", closes: "2026-12-27", oneFree: false },
  { code: "MOCKJAN1", title: "9 January mock", opens: "2027-01-09", closes: "2027-01-10", oneFree: true },
  { code: "MOCKJAN2", title: "23 January mock", opens: "2027-01-23", closes: "2027-01-24", oneFree: true },
  { code: "MOCKFEB1", title: "13 February mock", opens: "2027-02-13", closes: "2027-02-14", oneFree: true },
  { code: "MOCKFEB2", title: "27 February mock", opens: "2027-02-27", closes: "2027-02-28", oneFree: true },
  { code: "MOCKMAR1", title: "13 March mock", opens: "2027-03-13", closes: "2027-03-14", oneFree: true },
] as const;

const DAY = 24 * 60 * 60 * 1000;
const at = (date: string, time: string) => Date.parse(`${date}T${time}+01:00`);
const opensAt = (m: { opens: string }) => at(m.opens, "06:00:00");
const closesAt = (m: { closes: string }) => at(m.closes, "22:00:00");

/** The last moment a mock can be started: when the next one opens. private.mock_until does the same in the database. */
const takenUntil = (m: (typeof MONTHLY_MOCKS)[number]) => {
  const after = MONTHLY_MOCKS.find((n) => opensAt(n) > opensAt(m));
  return after ? opensAt(after) : opensAt(m) + 21 * DAY;
};

/** "late" is past its own close but still open to take. */
export type MonthlyMockState = "soon" | "open" | "late" | "over";

export const mockState = (mock: (typeof MONTHLY_MOCKS)[number], now = Date.now()): MonthlyMockState =>
  now < opensAt(mock) ? "soon" : now < closesAt(mock) ? "open" : now < takenUntil(mock) ? "late" : "over";

const withState = (mock: (typeof MONTHLY_MOCKS)[number], now: number) => ({ ...mock, state: mockState(mock, now) });

/** The mock to point a student to: the open one, then one still open to late entry, then the next one. */
export function monthlyMock(now = Date.now()) {
  const mock =
    MONTHLY_MOCKS.find((m) => now >= opensAt(m) && now < closesAt(m)) ??
    MONTHLY_MOCKS.find((m) => now >= closesAt(m) && now < takenUntil(m)) ??
    MONTHLY_MOCKS.find((m) => now < opensAt(m)) ??
    MONTHLY_MOCKS[MONTHLY_MOCKS.length - 1];
  return withState(mock, now);
}

/** The next mock still to open, or null after the last. */
export function nextMock(now = Date.now()) {
  const mock = MONTHLY_MOCKS.find((m) => now < opensAt(m));
  return mock ? withState(mock, now) : null;
}

/** The months that have a mock, as "2026-12". */
export const MOCK_MONTHS: string[] = [...new Set(MONTHLY_MOCKS.map((m) => m.opens.slice(0, 7)))];

export const monthName = (month: string) => new Date(`${month}-15T12:00:00+01:00`).toLocaleDateString("en-NG", { month: "long", year: "numeric" });

/** Months whose first mock has opened, latest first. */
export const openedMonths = (now = Date.now()) => MOCK_MONTHS.filter((month) => MONTHLY_MOCKS.some((m) => m.opens.startsWith(month) && now >= opensAt(m))).reverse();

/** The mock that takes a community week's place, given the week's Monday. */
export function mockInWeek(from: string) {
  const start = at(from, "00:00:00");
  return MONTHLY_MOCKS.find((m) => opensAt(m) >= start && opensAt(m) < start + 7 * DAY) ?? null;
}

export const dayName = (date: string) => new Date(`${date}T12:00:00+01:00`).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });
