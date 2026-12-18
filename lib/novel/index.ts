/** The JAMB novel: our own chapter notes and questions. Rules in ../jambprep-design/reading-text/SPEC.md. */
export const NOVEL_TITLE = "Wounds to Wings";
export const NOVEL_AUTHOR = "Samuel Adekoya";
/** The cover, in public/. Keep the same address in public/sw.js, which stores it on the device. */
export const NOVEL_COVER = "/novel/wounds-to-wings.jpg";
/** The database enforces the same number (20261207000002_jamb_novel.sql). */
export const FREE_CHAPTERS = 2;

export const isChapterOpen = (number: number, premium: boolean) => premium || number <= FREE_CHAPTERS;

export type NovelChapterRow = { number: number; title: string; ready: boolean; best: number | null; total: number | null };

export type NovelQuestion = { question: string; options: string[]; answer: number; why: string };

export type NovelBankQuestion = NovelQuestion & { id: string };

export const MOCK_MINUTES = 12;

export type NovelContent = {
  story: { heading: string; text: string }[];
  points: string[];
  who: { name: string; what: string }[];
  lesson: string;
  /** Who said what, in our own words. */
  sayings?: { who: string; said: string }[];
  questions: NovelQuestion[];
};

export type NovelChapter = { number: number; title: string; content: NovelContent | null };
