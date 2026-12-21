/**
 * Our copy of the JAMB brochure, read from plain files in public/brochure (made by `npm run brochure:pack`).
 * No database and no server code, so lookups cost nothing however many students ask.
 */
import { schoolSearchTerm, type CourseRequirements, type Institution } from "./brochure.ts";

const PAGE = 20;

type SchoolFile = { texts: string[]; courses: [number, string, number, number, number, number, string | null][] };

const files = new Map<string, Promise<unknown>>();

function read<T>(name: string): Promise<T> {
  let file = files.get(name);
  if (!file) {
    file = fetch(`/brochure/${name}.json`).then((response) => {
      if (!response.ok) throw new Error("unavailable");
      return response.json();
    });
    files.set(name, file);
    // A failed read is tried again next time.
    file.catch(() => files.delete(name));
  }
  return file as Promise<T>;
}

export async function findInstitutions(query: string): Promise<{ institutions: Institution[]; pages: number }> {
  const term = schoolSearchTerm(query);
  const all = await read<[number, string, string][]>("schools");
  // The school itself first; colleges affiliated to it also match the name.
  const own = (name: string) => (name.toLowerCase().startsWith(term) ? 0 : 1);
  const found = all
    .filter(([, name]) => name.toLowerCase().includes(term))
    .map(([id, name, state]) => ({ id, name, state }))
    .sort((a, b) => own(a.name) - own(b.name) || a.name.localeCompare(b.name));
  return { institutions: found.slice(0, PAGE), pages: Math.max(1, Math.ceil(found.length / PAGE)) };
}

export async function findCourses(
  schoolId: number,
  query: string,
  page = 1,
): Promise<{ courses: CourseRequirements[]; pages: number }> {
  const { texts, courses } = await read<SchoolFile>(String(schoolId));
  const term = query.trim().toLowerCase();
  const found = courses.filter(([, course]) => course.toLowerCase().includes(term));
  const shown = found.slice((page - 1) * PAGE, page * PAGE);
  // Each remark is its own file, so a student downloads only the ones on screen.
  const remarks = await Promise.all(shown.map((row) => (row[5] ? read<string>(`notes/${row[5]}`) : "")));
  return {
    courses: shown.map(([id, course, utme, olevel, entry, , updated], i) => ({
      id,
      course,
      utmeSubjects: texts[utme],
      olevel: texts[olevel],
      directEntry: texts[entry],
      remarks: remarks[i],
      updated,
    })),
    pages: Math.max(1, Math.ceil(found.length / PAGE)),
  };
}
