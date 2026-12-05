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
const QUOTED_WORD = /(?<![A-Za-z])'((?:[^']|(?<=[A-Za-z])'(?=[A-Za-z]))+)'(?![A-Za-z])/g;
/** s'ur'gical: the quotes sit inside one word. */
const QUOTED_LETTERS = /'([A-Za-z]+)'/g;

/** "Choose the option ... to the word underlined: sentence", with the word written in quotes. */
const UNDERLINED = /^\s*((?:Choose|Select) the (?:option|word(?:\/phrase)?) [^:]*\bunderlined(?: (?:words?(?: or phrase)?|phrase))?)\s*:\s*([\s\S]+)$/i;
const DOUBLE_QUOTED = /"([^"]+)"/g;
/** Some papers mark the word with asterisks. */
const STARRED = /\*([^*\n]+)\*/g;
/** _word_, but not a blank to be filled such as _____. */
const UNDERSCORED = /(?<![A-Za-z0-9_])_([^_\n]+)_(?![A-Za-z0-9_])/g;

/** Here the whole sentence is what is underlined. */
const STATEMENT = /^\s*(Choose the option nearest in meaning to the underlined statement):\s*([\s\S]+)$/i;

function underlined(raw: string): string | null {
  const whole = raw.match(STATEMENT);
  if (whole) return `${whole[1]}.\n\n<u>${whole[2].trim()}</u>`;
  const m = raw.match(UNDERLINED);
  if (!m) return null;
  const quotes = m[2].includes("*") ? STARRED : m[2].match(UNDERSCORED) ? UNDERSCORED : m[2].includes('"') ? DOUBLE_QUOTED : QUOTED_WORD;
  // With no quoted target, or more than one, nothing says which is meant.
  if (m[2].match(quotes)?.length !== 1) return null;
  return `${m[1]}.\n\n${m[2].trim().replace(quotes, "<u>$1</u>")}`;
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

/** A heading naming the syllabus section, which tells the student nothing. */
const HEADING = /^\s*(?:This question is based on (?:Literary Appreciation|General Literary Principles)\.|(?:Based on|In) (?:General Literary Principles|Figures of Speech and General Appreciation of Literature)[:,])\s*/i;
/** "Based on the excerpt from SOURCE: ‘lines,’ what ...?" */
const QUOTED_EXTRACT = /^Based on the excerpt(?: from ([^:]+))?:\s*‘([\s\S]+)’,?\s*(what\b[\s\S]+)$/i;
const capitalised = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const unheaded = (s: string) => (HEADING.test(s) ? capitalised(s.replace(HEADING, "")) : s);

/**
 * Credits the source gets wrong: invented lines put under real books (one a book published after
 * the paper that quotes it), and a Henry V speech given to Henry IV. The question is answered from
 * the line itself, so the credit is dropped and the line kept.
 */
const WRONG_CREDIT = new RegExp(
  String.raw`^From \*(?:${[
    "Purple Hibiscus", "The Secret Lives of Baba Segi’s Wives", "Half of a Yellow Sun", "Oil on Water",
    "Teaching My Mother How to Give Birth", "City Without People", "Naked Soles", "This Is How We Disappear",
    "The Beautyful Ones Are Not Yet Born", "An Orchestra of Minorities", "Every Day Is for the Thief", "Becoming",
    "The Death of Vivek Oji", "The Girl with the Louding Voice", "Questions for Ada", "Soft Magic", "Bone",
    "Collective Amnesia", "Born a Crime", "His Only Wife", "Freshwater", "Tomorrow Died Yesterday",
    "Butter Honey Pig Bread", "Girls That Never Die", "Bearing Heavy Things", "The Careless Seamstress",
    "Henry IV, Part 1",
  ].join("|")})\*[^:]*:\s*`,
);

/** Titles are typed between asterisks; they are shown in italics. */
export function shapeLiterature(text: string): EnglishShape {
  const shape = literature(text);
  const italics = (s: string) => s.replace(STARRED, "<i>$1</i>");
  return { ...shape, question: italics(shape.question), passage: shape.passage === null ? null : italics(shape.passage) };
}

/** A Literature extract: speakers are divided by "|" and the source is named before or after it. */
function literature(text: string): EnglishShape {
  const raw = unheaded(text).replace(WRONG_CREDIT, "");
  const quoted = raw.match(QUOTED_EXTRACT);
  if (quoted) {
    const source = quoted[1] ? `\n\nFrom ${quoted[1].trim()}` : "";
    return { question: capitalised(quoted[3].trim()), passage: `${quoted[2].replace(/,$/, "")}${source}`, setText: null };
  }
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

/** "What ...? Passage: text": the question comes first. */
const ASKED_FIRST = /^\s*([^:]+?\?)\s*Passage:\s*([\s\S]+)$/;
/** "Read the passage ...: text Question: What ...?" */
const LABELLED = /^\s*(?:Read the passage(?: carefully)?(?: and answer the question)?|Passage):\s*'?([\s\S]+?)\s*Question:\s*'?([\s\S]+?)'?\s*$/i;
/** The same with no label: the question is the closing sentence. */
const UNLABELLED = /^\s*Read the passage(?: carefully)?(?: and answer the question)?:\s*([\s\S]+?[.!])\s+((?:What|Which|How|Why|According)\b[^.?!]*\?)\s*$/;

function runInPassage(raw: string): EnglishShape | null {
  const first = raw.match(ASKED_FIRST);
  if (first) return { question: first[1].trim(), passage: first[2].trim(), setText: null };
  const m = raw.match(LABELLED) ?? raw.match(UNLABELLED);
  if (!m) return null;
  const question = m[2].trim();
  return { question: question.endsWith("?") ? question : `${question}?`, passage: m[1].trim(), setText: null };
}

export function shapeEnglish(raw: string): EnglishShape {
  const book = SET_TEXTS.find((t) => raw.trimStart().toLowerCase().startsWith(`based on ${t.title.toLowerCase()}`));
  if (book) return { question: raw, passage: null, setText: book.provider };
  const p = raw.match(PASSAGE);
  if (p) return { question: p[2].trim(), passage: p[1].trim(), setText: null };
  const runIn = runInPassage(raw);
  if (runIn) return runIn;
  return { question: instructed(raw).replace(STARRED, "<i>$1</i>"), passage: null, setText: null };
}
