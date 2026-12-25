/** Literature in English set texts, 2027 UTME. Rules in ../jambprep-design/literature-texts/SPEC.md. */
export type TextKind = "drama" | "novel" | "poem";
export type SetText = { slug: string; title: string; author: string; kind: TextKind; ready?: boolean };

export const SET_TEXTS: SetText[] = [
  { slug: "antony-and-cleopatra", title: "Antony and Cleopatra", author: "William Shakespeare", kind: "drama", ready: true },
  { slug: "marriage-of-anansewa", title: "The Marriage of Anansewa", author: "Efua Sutherland", kind: "drama" },
  { slug: "so-the-path-does-not-die", title: "So the Path Does Not Die", author: "Pede Hollist", kind: "novel" },
  { slug: "redemption-road", title: "Redemption Road", author: "Elma Shaw", kind: "novel" },
  { slug: "path-of-lucas", title: "Path of Lucas", author: "Susanne Bellefeuille", kind: "novel" },
  { slug: "once-upon-a-time", title: "Once Upon a Time", author: "Gabriel Okara", kind: "poem" },
  { slug: "new-tongue", title: "New Tongue", author: "Elizabeth L. A. Kamara", kind: "poem" },
  { slug: "night", title: "Night", author: "Wole Soyinka", kind: "poem" },
  { slug: "not-my-business", title: "Not My Business", author: "Niyi Osundare", kind: "poem" },
  { slug: "hearty-garlands", title: "Hearty Garlands", author: "S. O. H. Afriyie-Vidza", kind: "poem" },
  { slug: "the-breast-of-the-sea", title: "The Breast of the Sea", author: "Syl Cheney-Coker", kind: "poem" },
  { slug: "she-walks-in-beauty", title: "She Walks in Beauty", author: "Lord Byron", kind: "poem", ready: true },
  { slug: "the-nuns-priests-tale", title: "The Nun’s Priest’s Tale", author: "Geoffrey Chaucer", kind: "poem", ready: true },
  { slug: "the-telephone-call", title: "The Telephone Call", author: "Fleur Adcock", kind: "poem" },
  { slug: "the-stone", title: "The Stone", author: "Wilfrid Wilson Gibson", kind: "poem", ready: true },
];

export const KIND_LABEL: Record<TextKind, string> = { drama: "Drama", novel: "Novels", poem: "Poems" };

/**
 * The database enforces the same rule (private.literature_open): Antony and Cleopatra is free in full; every other
 * text gives part 0 ("Start here") and part 1.
 */
const FULLY_FREE = ["antony-and-cleopatra"];
export const LAST_FREE_PART = 1;
export const isTextFree = (slug: string) => FULLY_FREE.includes(slug);
export const isPartOpen = (slug: string, part: number, premium: boolean) => premium || isTextFree(slug) || part <= LAST_FREE_PART;

export const findText = (slug: string) => SET_TEXTS.find((t) => t.slug === slug && t.ready);

export type LiteraturePartRow = { part: number; title: string; best: number | null; total: number | null };

export type LiteratureQuestion = { question: string; extract: string | null; options: string[]; answer: number; why: string; past: string | null };
export type LiteratureBankQuestion = LiteratureQuestion & { id: string };

export type LiteratureContent = {
  story: { heading: string; text: string }[];
  points: string[];
  who: { name: string; what: string }[];
  /** Heading over the quoted lines. "Who said it" when not given. */
  sayingsTitle?: string;
  sayings?: { who: string; line: string; meaning: string }[];
  words?: { word: string; meaning: string }[];
  themes?: { name: string; text: string }[];
  devices?: { name: string; example: string; note: string }[];
};

export type LiteraturePart = { part: number; title: string; content: LiteratureContent; checks: LiteratureQuestion[] };
