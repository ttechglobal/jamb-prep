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
  /** 0 to 3. Earned and kept. Awarded from the score over the last three rounds: 50%, 70%, 90%. */
  stars: 0 | 1 | 2 | 3;
  answers: number;
  days: number;
  /** Rounds counted toward the score, 0 to 3. The last three rounds on this topic. */
  rounds: number;
  /** Correct answers over the last three rounds, as a whole percent. Null before the first round. */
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
  /** Rounds counted toward this topic's score after this round, 1 to 3. */
  rounds: number | null;
  /** The score over the last three rounds, as a whole percent. */
  percent: number | null;
  checkpoint: boolean;
  units: { unitId: string; starsBefore: number; starsAfter: number; rounds: number; percent: number | null }[];
}
