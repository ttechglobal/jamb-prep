/** This season's monthly mocks, kept here so the Practice card needs no database call. Only the December mock is free; the rest are Premium (the database enforces it: quizzes.premium_only). */

export const MONTHLY_MOCKS = [
  { code: "MOCKDEC", title: "December mock", opens: "2026-12-26", closes: "2026-12-27", free: true },
  { code: "MOCKJAN", title: "January mock", opens: "2027-01-23", closes: "2027-01-24", free: false },
  { code: "MOCKFEB", title: "February mock", opens: "2027-02-27", closes: "2027-02-28", free: false },
  { code: "MOCKMAR", title: "March mock", opens: "2027-03-27", closes: "2027-03-28", free: false },
] as const;

const DAY = 24 * 60 * 60 * 1000;
const at = (date: string, time: string) => Date.parse(`${date}T${time}+01:00`);

export type MonthlyMockState = "soon" | "open" | "over";

/** The mock to show on Practice: from 10 days before it opens until 7 days after it closes. */
export function monthlyMock(now = Date.now()) {
  for (const mock of MONTHLY_MOCKS) {
    const opens = at(mock.opens, "06:00:00");
    const closes = at(mock.closes, "22:00:00");
    if (now < opens - 10 * DAY || now > closes + 7 * DAY) continue;
    const state: MonthlyMockState = now < opens ? "soon" : now < closes ? "open" : "over";
    return { ...mock, state };
  }
  return null;
}
