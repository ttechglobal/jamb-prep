/**
 * A Read & Learn lesson as plain data (EXL's `exl-keypoints-1` format): sections made of blocks, a few practice
 * questions and a short "remember". It carries no styling, so this app shows it in its own look.
 */

export type KPChoice = { text: string; correct: boolean; feedback: string };

export type KPInteract = {
  hint?: string;
  /** Parts of the drawing shown before anything is tapped. */
  start?: string[];
  replaces?: string[];
  choices: { id: string; label: string; show: string[] }[];
};

export type KPAnim = {
  /** Seconds for one run. */
  dur: number;
  loop?: boolean;
  /** Where in the run (0 to 1) the picture rests before it is played. */
  poster?: number;
  parts: { id: string; cx?: number; cy?: number; keys: { t: number; x?: number; y?: number; rot?: number; p?: number }[] }[];
};

export type KPBlock =
  | { type: "text"; text: string }
  | { type: "table"; head: string[]; rows: string[][] }
  | { type: "figure"; alt: string; svg: string; interact?: KPInteract; anim?: KPAnim }
  | { type: "example"; label: string; question: string; steps: string[]; answer: string }
  | { type: "check"; question: string; choices: KPChoice[] }
  | { type: "watchout"; text: string };

export type KPSection = { id: string; title: string; blocks: KPBlock[] };

export type KPQuestion = { level: string; question: string; choices: KPChoice[]; solution: string };

export type KPLesson = {
  id: string;
  title: string;
  sections: KPSection[];
  practice: KPQuestion[];
  remember: string;
};
