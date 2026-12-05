/**
 * Use of English rows carry things inside the question text that our format keeps apart: a whole
 * comprehension passage, the word or letters a question asks about (written in quotes, though the
 * instruction says "in italics" or "underlined"), and questions about the set book mixed into the
 * paper. This reads those, only from the exact shapes the source uses. Anything else is left as it
 * is, so the ordinary content rules hold it back.
 */
import { SET_TEXTS } from "./subjects.ts";

export interface EnglishShape {
  question: string;
  /** The comprehension passage, shared by the questions that quote the same one. */
  passage: string | null;
  /** The MyQuest name of the set book the question is about. */
  setText: string | null;
}

const PASSAGE = /^\s*Read the passage:\s*'([\s\S]+)'\s*Question:\s*([\s\S]+)$/i;
const INSTRUCTED = /^\s*In each of (?:the )?questions,\s*([^:]+):\s*([\s\S]+)$/i;

/** 'word' marked as a whole word, so the apostrophe in "government's" is left alone. */
const QUOTED_WORD = /(?<![A-Za-z])'([^']+)'(?![A-Za-z])/g;
/** s'ur'gical: the quotes sit inside one word. */
const QUOTED_LETTERS = /'([A-Za-z]+)'/g;

/** "Choose the option ... to the word underlined: sentence", with the word written in quotes. */
const UNDERLINED = /^\s*(Choose the option [^:]*\bunderlined)\s*:\s*([\s\S]+)$/i;

function underlined(raw: string): string | null {
  const m = raw.match(UNDERLINED);
  // With no quoted target, or more than one, nothing says which is meant.
  if (!m || m[2].match(QUOTED_WORD)?.length !== 1) return null;
  return `${m[1]}.\n\n${m[2].trim().replace(QUOTED_WORD, "<u>$1</u>")}`;
}

function instructed(raw: string): string {
  const marked = underlined(raw);
  if (marked) return marked;
  const m = raw.match(INSTRUCTED);
  if (!m) return raw;
  const instruction = m[1].trim();
  let target = m[2].trim();
  if (/\bitalics\b/i.test(instruction)) target = target.replace(QUOTED_WORD, "<b><i>$1</i></b>");
  else if (/\bunderlined\b/i.test(instruction)) target = target.replace(QUOTED_LETTERS, "<u>$1</u>");
  return `${instruction[0].toUpperCase()}${instruction.slice(1).replace(/\.$/, "")}.\n\n${target}`;
}

const EXTRACT = /^\s*Read the extract below and answer the question\.?\s*(?:\(from ([^)]+)\)\s*:)?\s*([\s\S]+?)\s*Question:\s*([\s\S]+)$/i;

/** A Literature extract: speakers are divided by "|" and the source is named before or after it. */
export function shapeLiterature(raw: string): EnglishShape {
  const m = raw.match(EXTRACT);
  if (!m) return { question: raw, passage: null, setText: null };
  const culled = m[2].match(/\s*\((?:culled )?from ([^)]+)\)[.\s]*$/i);
  const body = m[2]
    .slice(0, culled ? culled.index : undefined)
    .replace(/^In (?=[A-Z]{3,}:)/, "")
    .replace(/^'|'$/g, "")
    // The same extract is typed with two to four closing dots, which would store it more than once.
    .replace(/[.][.]+$/, "...")
    .split(/\s*\|\s*/)
    .join("\n\n");
  const source = m[1] ?? culled?.[1];
  return { question: m[3].trim(), passage: source ? `${body}\n\nFrom ${source.trim()}` : body, setText: null };
}

export function shapeEnglish(raw: string): EnglishShape {
  const book = SET_TEXTS.find((t) => raw.trimStart().toLowerCase().startsWith(`based on ${t.title.toLowerCase()}`));
  if (book) return { question: raw, passage: null, setText: book.provider };
  const p = raw.match(PASSAGE);
  if (p) return { question: p[2].trim(), passage: p[1].trim(), setText: null };
  return { question: instructed(raw), passage: null, setText: null };
}
