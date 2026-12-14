/** What the organisation admin pages and the downloaded sheet read. */
export interface Organisation {
  id: string;
  name: string;
  code: string;
  active: boolean;
  about: string | null;
  logo: string | null;
  /** Set on a test link: the organisation it is for. */
  test_of: string | null;
  places: number;
  used: number;
  joined: number;
}

export interface SponsoredStudent {
  id: string;
  name: string;
  /** For our admin only. It is never put in the sheet an organisation receives. */
  account: string | null;
  joined: string;
  placed: boolean;
  premium_until: string | null;
  last_active: string | null;
  streak: number;
  sessions: number;
  questions: number;
  subjects: { subject: string; answered: number; correct: number }[];
  mocks: number;
  best_mock: number | null;
}

export function accuracy(rows: SponsoredStudent["subjects"]): number | null {
  const answered = rows.reduce((n, r) => n + r.answered, 0);
  return answered ? Math.round((rows.reduce((n, r) => n + r.correct, 0) / answered) * 100) : null;
}

export const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" }) : "";

/** One cell of a CSV file. A leading =, +, - or @ would run as a formula in Excel, so it is quoted off. */
const cell = (value: string | number | null) => {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The weekly progress sheet: one row per student, one accuracy column per subject anyone has practised. */
export function progressSheet(students: SponsoredStudent[]): string {
  const subjects = [...new Set(students.flatMap((s) => s.subjects.map((x) => x.subject)))].sort();
  const title = (slug: string) => slug.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  const header = [
    "Name", "Place", "Joined", "Last active", "Streak (days)", "Practice sessions", "Questions answered", "Accuracy %",
    "Mocks taken", "Best mock (of 400)", ...subjects.map((s) => `${title(s)} %`),
  ];
  const rows = students.map((s) => [
    s.name, s.placed ? "Sponsored" : "Free", day(s.joined), day(s.last_active), s.streak, s.sessions, s.questions, accuracy(s.subjects),
    s.mocks, s.best_mock, ...subjects.map((slug) => accuracy(s.subjects.filter((x) => x.subject === slug))),
  ]);
  // The byte-order mark makes Excel read the names as UTF-8.
  return `﻿${[header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}
