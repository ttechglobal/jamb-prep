/**
 * Answers a typed question with no AI: our checked answers, or the JAMB brochure for a course.
 * The brochure lookups are passed in, so this runs in the browser and in tests.
 */
import { SCHOOL_ALIASES } from "./brochure.ts";
import type { CourseRequirements, Institution } from "./brochure.ts";
import { FAQS } from "./faqs.ts";
import type { Faq } from "./faqs.ts";
import type { Answer } from "./types.ts";

/** What the chat already knows, so "Law" can answer "Which course?". */
export type Context = { school?: string; course?: string };

export type Lookups = {
  findInstitutions: (school: string) => Promise<{ institutions: Institution[] }>;
  findCourses: (institutionId: number, course: string) => Promise<{ courses: CourseRequirements[] }>;
};

export const normalise = (text: string) =>
  text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const has = (text: string, phrase: string) => ` ${text} `.includes(` ${phrase} `);

export function matchFaq(text: string, faqs: Faq[] = FAQS): Faq | null {
  const t = normalise(text);
  let best: Faq | null = null;
  for (const faq of faqs) {
    if (!faq.match.every((group) => group.some((phrase) => has(t, phrase)))) continue;
    if (!best || faq.match.length > best.match.length) best = faq;
  }
  return best;
}

const NOT_A_NAME = new Set("a an the which what any my your this that each every in at for of to is".split(" "));

/** The school named in the text: the words used, and the name the brochure searches by. */
export function findSchool(text: string): { said: string; search: string } | null {
  const t = normalise(text);
  for (const word of t.split(" ")) if (Object.hasOwn(SCHOOL_ALIASES, word)) return { said: word, search: SCHOOL_ALIASES[word] };
  for (const full of Object.values(SCHOOL_ALIASES)) if (has(t, normalise(full))) return { said: normalise(full), search: full };
  const of = t.match(/\b(?:federal )?university of [a-z]+(?: state)?\b/);
  if (of) return { said: of[0], search: of[0] };
  const named = t.match(/\b([a-z]+)(?: state)? university\b/);
  if (named && !NOT_A_NAME.has(named[1])) return { said: named[0], search: named[0] };
  return null;
}

const COURSE_ALIASES: [RegExp, string][] = [
  [/\b(medicine( and surgery)?|med and surg|mbbs)\b|\bmed\b/, "medicine"],
  [/\bcomp(uter)? sci(ence)?\b/, "computer science"],
  [/\bmass comm?(unication)?\b/, "mass communication"],
  [/\bbus(iness)? admin(istration)?\b/, "business administration"],
  [/\bpol(itical)? sci(ence)?\b/, "political science"],
  [/\b(mls|med(ical)? lab(oratory)?( science)?)\b/, "medical laboratory"],
  [/\bnursing( science)?\b/, "nursing"],
];

/** Words that are part of asking, not part of a course's name. */
const FILLER = new Set(
  (
    "a an and are as at be can could course courses do does for from get give go i if in into is it jamb know me my need needed needs of offer offered on or please plz " +
    "study studying tell the their there to want what whats which who will with would you your about subject subjects combination combinations combo require required " +
    "requires requirement requirements olevel o level waec neco credit credits utme admission read write am hi hello good morning afternoon evening sir ma school university how much"
  ).split(" "),
);

const ASKS_REQUIREMENTS = /\b(subjects?|combination|combo|requirements?|require[sd]?|olevel|o level|credits?|need|needed|study|studying)\b/;

/** The course named: a common short form, or whatever is left once the school and filler words are gone. */
export function findCourse(text: string, schoolSaid?: string): string {
  let t = normalise(text);
  if (schoolSaid) t = ` ${t} `.replace(` ${schoolSaid} `, " ").trim();
  for (const [pattern, course] of COURSE_ALIASES) if (pattern.test(t)) return course;
  const rest = t.split(" ").filter((word) => word && !FILLER.has(word));
  return rest.length <= 4 ? rest.join(" ") : "";
}

/** University of Lagos list on IBASS, checked 16 December 2026 (our subject guide). */
export const GENERAL_COMBINATIONS: Record<string, string> = {
  medicine: "Biology, Chemistry and Physics",
  nursing: "Biology, Chemistry and Physics",
  pharmacy: "Physics, Chemistry and Biology",
  "medical laboratory": "Biology, Chemistry and Physics",
  "computer science": "Mathematics, Physics, and Chemistry or Biology",
  "civil engineering": "Mathematics, Physics and Chemistry",
  "electrical engineering": "Mathematics, Physics and Chemistry",
  "mechanical engineering": "Mathematics, Physics and Chemistry",
  law: "any three Arts or Social Science subjects",
  accounting: "Mathematics, Economics, and one of Financial Accounting, Geography, Government or Biology",
  "business administration": "Mathematics, Economics and one more subject",
  "mass communication": "Literature, and two Arts or Social Science subjects",
  "political science": "Government, Economics or Geography, and one of History, Literature or CRS/IRS",
};

const SMALL = /^(of|and|in|the|for)$/;

/** The brochure writes names in capitals. */
export const titleCase = (name: string) =>
  name
    .toLowerCase()
    .split(" ")
    .map((word, i) => (i > 0 && SMALL.test(word) ? word : word.replace(/[a-z]/, (c) => c.toUpperCase())))
    .join(" ");

const IBASS = { title: "JAMB brochure (IBASS)", url: "https://ibass.jamb.gov.ng" };
const SCHOOLS = ["UNILAG", "UI", "OAU", "UNN"];
const COURSES = ["Medicine", "Law", "Nursing", "Computer Science"];

const lines = (text: string) => text.split("\n").filter(Boolean);

/** Longer notes are JAMB's faculty-wide lists about many schools: they stay under Courses. */
const SHORT_NOTE = 600;

export function brochureAnswer(school: string, course: CourseRequirements): Answer {
  return {
    text: `${titleCase(course.course)} at ${titleCase(school)}`,
    sections: [
      { title: "UTME subjects", items: lines(course.utmeSubjects) },
      { title: "O'level", items: lines(course.olevel) },
      { title: "Also", items: course.remarks.length > SHORT_NOTE ? [] : lines(course.remarks) },
    ].filter((section) => section.items.length),
    note: `${course.updated ? `JAMB last changed this on ${course.updated}. ` : ""}Confirm on IBASS before you register.`,
    sources: [IBASS],
  };
}

/** `sure` is false when the "course" is only left-over words, so finding none means we did not understand. */
async function requirements(school: { said: string; search: string }, course: string, lookups: Lookups, sure: boolean): Promise<Answer> {
  try {
    const found = (await lookups.findInstitutions(school.search)).institutions[0];
    if (!found) return { text: "I could not find that university. Try its full name, or use Courses.", sources: [IBASS], failed: true };
    const name = titleCase(found.name);
    const courses = (await lookups.findCourses(found.id, course)).courses.filter((c) => c.utmeSubjects);
    if (!courses.length && !sure) return UNKNOWN;
    if (!courses.length) return { text: `The JAMB brochure lists no course called "${course}" at ${name}. Try another name, or look under Courses.`, sources: [IBASS], failed: true };
    const exact = courses.find((c) => normalise(c.course) === normalise(course));
    if (exact || courses.length === 1) return brochureAnswer(found.name, exact ?? courses[0]);
    return {
      text: `Which course at ${name}?`,
      choices: courses.slice(0, 8).map((c) => ({ label: titleCase(c.course), send: `${titleCase(c.course)} at ${school.said}` })),
    };
  } catch {
    return { text: "The JAMB brochure is not answering. Try again in a few minutes.", sources: [IBASS], failed: true };
  }
}

const UNKNOWN: Answer = {
  text: "We don't have that information yet. Send it to us and we'll get back to you.",
  note: "Name the course and school for subject requirements, or try one of these.",
  choices: [
    { label: "Registration steps", send: "How do I register for JAMB?" },
    { label: "Fees", send: "How much is the JAMB form?" },
    { label: "Dates", send: "When does JAMB registration close?" },
    { label: "Law at UNILAG", send: "Subject combination for Law at UNILAG" },
  ],
  unknown: true,
};

export async function respond(text: string, context: Context, lookups: Lookups): Promise<{ answer: Answer; context: Context }> {
  const t = normalise(text);
  if (/\b(polytechnic|poly|college of education)\b/.test(t)) {
    return { answer: { text: "I only cover universities for now. Check polytechnics and colleges on IBASS.", sources: [IBASS], failed: true }, context: {} };
  }

  const school = findSchool(text);
  const faq = matchFaq(text);
  const asks = ASKS_REQUIREMENTS.test(t);
  const rest = findCourse(text, school?.said);
  const known = Object.hasOwn(GENERAL_COMBINATIONS, rest);
  // Left-over words are only taken for a course when the rest of the message points that way.
  const answering = !faq && rest !== "" && (!!school || asks || known || !!context.school);
  const course = answering && !/^(register|registration|cut off|cutoff)$/.test(rest) ? rest : "";

  const about = !faq ? !!school || !!course : asks && !!school && !!course;
  if (!about) return { answer: faq?.answer ?? UNKNOWN, context };

  const theSchool = school ?? (context.school ? findSchool(context.school) : null);
  const theCourse = course || context.course || "";
  if (theSchool && theCourse) {
    const answer = await requirements(theSchool, theCourse, lookups, asks || Object.hasOwn(GENERAL_COMBINATIONS, theCourse));
    return { answer, context: answer.unknown ? { school: theSchool.said } : { school: theSchool.said, course: theCourse } };
  }
  if (theSchool) {
    return {
      answer: { text: "Which course?", choices: COURSES.map((name) => ({ label: name, send: name })) },
      context: { school: theSchool.said },
    };
  }
  const general = GENERAL_COMBINATIONS[theCourse];
  return {
    answer: {
      text: general ? `For ${titleCase(theCourse)}, sit Use of English with ${general}. Which school? Some differ.` : "Which school? Requirements differ.",
      note: general ? "This is what the University of Lagos lists. Name your school to see its own." : undefined,
      sources: general ? [IBASS] : undefined,
      choices: SCHOOLS.map((name) => ({ label: name, send: name })),
    },
    context: { course: theCourse },
  };
}
