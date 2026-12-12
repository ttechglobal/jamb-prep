/** What admin_home returns that the Overview and Usage pages read. */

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
  funnel: { step: string; visitors: number }[];
  users: { joined: number; payers: number; revenue_kobo: number };
  joined_before: number;
  insights?: {
    active: number;
    active_before: number;
    features: Feature[];
    reminders: { on: number; on_back: number; off: number; off_back: number };
    install?: Install;
  };
  /** Missing until the database change is applied. */
  today?: {
    /** Missing until the database change of 12 Dec is applied. */
    members?: number;
    quiet_once: number;
    reports: number;
    reminder_members: number;
    reminder_last_sent: string | null;
    people: { day: string; people: number }[];
  };
}
