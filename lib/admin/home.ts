/** What admin_home_window returns that the Overview and Usage pages read. */

export interface Feature {
  feature: string;
  people: number;
  started: number;
  finished: number;
  /** Rounds left before the first answer. */
  unanswered: number;
}

export interface Install {
  /** When counting began. Null before the first one arrives. */
  since: string | null;
  offered: number;
  tapped: number;
  installed: number;
  asked: number;
  turned_on: number;
  compare: { installed: number; installed_back: number; other: number; other_back: number };
}

export interface Home {
  season: number;
  funnel: { step: string; visitors: number }[];
  members: number;
  joined: number;
  /** Null when there is no period before inside the year. */
  joined_before: number | null;
  active: number;
  active_before: number | null;
  /** Practised in the range and on an earlier day too. */
  returning: number;
  payers: number;
  revenue_kobo: number;
  features: Feature[];
  people: { day: string; people: number }[];
  unit: "day" | "week";
  install: Install;
  today: {
    quiet_once: number;
    reports: number;
    reminder_members: number;
    reminder_last_sent: string | null;
  };
}
