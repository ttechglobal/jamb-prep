export type PathOrder = "asked" | "syllabus";
export type PathMode = "path" | "practice";

/** One step on the trail: a named group of topics, with what this student has earned on it. */
export interface PathUnit {
  id: string;
  slug: string;
  name: string;
  /** The syllabus theme this unit belongs to. Null for a topic nobody has grouped yet. */
  theme: string | null;
  themeOrder: number | null;
  questionCount: number;
  askedRank: number;
  syllabusRank: number;
  /** 0 to 3. Earned and kept. Awarded from the best single round: 60%, 70%, 80%. */
  stars: 0 | 1 | 2 | 3;
  answers: number;
  days: number;
  /** Finished rounds with 5 or more answers on this topic. */
  rounds: number;
  /** The best single round, as a whole percent. Null before the first round. */
  percent: number | null;
  /** Come back to this: recent answers have slipped, or the topic has been left alone for too long. A live flag, never a lost star. */
  revisit: boolean;
}

export interface PathCheckpoint {
  unitIds: string[];
  accuracy: number | null;
  at: string;
}

export interface PathData {
  subjectId: string;
  units: PathUnit[];
  checkpoints: PathCheckpoint[];
  prefs: { mode: PathMode | null; order: PathOrder | null };
}

export interface PathOverviewSubject {
  subjectId: string;
  unitCount: number;
  started: number;
  stars: number;
  maxStars: number;
  /** One entry per unit in the student's order, for the dots on Home. */
  trail: { stars: number; revisit: boolean }[];
  next: { id: string; name: string; index: number } | null;
}

export interface PathOverview {
  mode: PathMode | null;
  order: PathOrder;
  subjects: PathOverviewSubject[];
}

/** What a finished round did to the path. Part of the session reward. */
export interface PathReward {
  unitId: string | null;
  starsBefore: number | null;
  starsAfter: number | null;
  /** Rounds on this topic so far, this one included. */
  rounds: number | null;
  /** This round's score on the topic, as a whole percent. Null when it had fewer than 5 answers. */
  percent: number | null;
  /** The best single round, which the stars come from. */
  best?: number | null;
  checkpoint: boolean;
  units: { unitId: string; starsBefore: number; starsAfter: number; rounds: number; percent: number | null }[];
}
