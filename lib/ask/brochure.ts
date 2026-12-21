/**
 * Reads the JAMB brochure (IBASS): schools, their courses, and what each course asks for.
 * Server only. JAMB does not document this address, so callers must handle it failing.
 * Rules: ../jambprep-design/ask/SPEC.md
 */

const BASE = "https://octopus-app-2-93mpv.ondigitalocean.app/api";

export const INSTITUTION_TYPES = { degree: 4, nd: 2, nce: 1 } as const;
export type InstitutionType = keyof typeof INSTITUTION_TYPES;

/** What students type, mapped to the name the brochure searches by. */
export const SCHOOL_ALIASES: Record<string, string> = {
  babcock: "babcock university",
  covenant: "covenant university",
  abu: "ahmadu bello university",
  eksu: "ekiti state university",
  funaab: "federal university of agriculture, abeokuta",
  futa: "federal university of technology, akure",
  futminna: "federal university of technology, minna",
  futo: "federal university of technology, owerri",
  lasu: "lagos state university",
  oau: "obafemi awolowo university",
  oou: "olabisi onabanjo university",
  ui: "university of ibadan",
  uniabuja: "university of abuja",
  uniben: "university of benin",
  unical: "university of calabar",
  uniilorin: "university of ilorin",
  unilag: "university of lagos",
  unilorin: "university of ilorin",
  uniport: "university of port harcourt",
  uniuyo: "university of uyo",
  unizik: "nnamdi azikiwe university",
  unn: "university of nigeria",
};

export type Institution = { id: number; name: string; state: string };

export type CourseRequirements = {
  id: number;
  course: string;
  utmeSubjects: string;
  olevel: string;
  directEntry: string;
  remarks: string;
  /** When JAMB last changed this record, as YYYY-MM-DD. */
  updated: string | null;
};

export function schoolSearchTerm(input: string): string {
  const term = input.trim().toLowerCase().replace(/\s+/g, " ");
  return SCHOOL_ALIASES[term.replace(/[^a-z]/g, "")] ?? term;
}

// The brochure's text holds HTML and UTF-8 that was read as Windows-1252.
const BROKEN: [RegExp, string][] = [
  [/â€œ/g, "“"],
  [/â€™/g, "’"],
  [/â€˜/g, "‘"],
  [/â€“/g, "–"],
  [/â€”/g, "—"],
  [/â€\u009d?/g, "”"],
];

export function cleanText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let text = raw
    // Line breaks in the source are only wrapping; real ones come from the tags.
    .replace(/\s+/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|li|div)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&sq;/g, "’")
    .replace(/&dq;|&quot;/g, '"')
    .replace(/&amp;/g, "&");
  for (const [broken, fixed] of BROKEN) text = text.replace(broken, fixed);
  text = text.replace(/Â/g, " ");
  return text
    .split(/\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

type Page<T> = { data: T[]; current_page: number; last_page: number };

async function post<T>(path: string, body: Record<string, unknown>, fetcher: typeof fetch): Promise<Page<T>> {
  const response = await fetcher(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Brochure request failed (${response.status}): ${path}`);
  const json = (await response.json()) as { data?: Page<T> };
  if (!Array.isArray(json.data?.data)) throw new Error(`Brochure reply has a new shape: ${path}`);
  return json.data;
}

export async function findInstitutions(
  query: string,
  { type = "degree", page = 1, fetcher = fetch }: { type?: InstitutionType; page?: number; fetcher?: typeof fetch } = {},
): Promise<{ institutions: Institution[]; pages: number }> {
  const result = await post<{ id: number; title: string; state?: string }>(
    `/ibass/institutions?page=${page}`,
    { inst_type: INSTITUTION_TYPES[type], inst_category: "", inst_search: schoolSearchTerm(query) },
    fetcher,
  );
  const term = schoolSearchTerm(query);
  // The school itself first; colleges affiliated to it also match the name.
  const own = (name: string) => (name.toLowerCase().startsWith(term) ? 0 : 1);
  const institutions = result.data.map((row) => ({
    id: row.id,
    name: cleanText(row.title),
    state: cleanText(row.state),
  }));
  return { institutions: institutions.sort((a, b) => own(a.name) - own(b.name)), pages: result.last_page };
}

type ProgrammeRow = {
  id: number;
  title: string;
  subjects?: string;
  utme_requirements?: string;
  de_requirements?: string;
  remarks?: string;
  updated_at?: string;
};

export function toRequirements(row: ProgrammeRow): CourseRequirements {
  // The brochure's names are the other way round from what they hold:
  // `subjects` is the UTME combination, `utme_requirements` is the O'level passes.
  return {
    id: row.id,
    course: cleanText(row.title),
    utmeSubjects: cleanText(row.subjects),
    olevel: cleanText(row.utme_requirements),
    directEntry: cleanText(row.de_requirements),
    remarks: cleanText(row.remarks),
    updated: row.updated_at?.slice(0, 10) ?? null,
  };
}

export async function findCourses(
  institutionId: number,
  query: string,
  { page = 1, fetcher = fetch }: { page?: number; fetcher?: typeof fetch } = {},
): Promise<{ courses: CourseRequirements[]; pages: number }> {
  const result = await post<ProgrammeRow>(
    `/ibass/institution/programmes/${institutionId}?page=${page}`,
    { course_search: query.trim() },
    fetcher,
  );
  return { courses: result.data.map(toRequirements), pages: result.last_page };
}
