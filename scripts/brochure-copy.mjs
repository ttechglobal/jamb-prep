// Keeps our own copy of the JAMB brochure (universities), so students never depend on JAMB's server.
// Run: npm run brochure:fetch (slow on purpose, resumes where it stopped), then npm run brochure:pack
// Rules: ../jambprep-design/ask/SPEC.md
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { findCourses, findInstitutions } from "../lib/ask/brochure.ts";

const FILE = "data/brochure/universities.json";
const OUT = "public/brochure";
/** Their limit is 60 requests in a window; this stays well under it. */
const GAP = 1600;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function politely(url, init) {
  for (let attempt = 1; ; attempt++) {
    await sleep(GAP);
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
      if (response.ok || attempt >= 6) return response;
      console.log(`  ${response.status}, waiting before trying again`);
      await sleep(response.status === 429 ? 65_000 : 10_000 * attempt);
    } catch (error) {
      if (attempt >= 6) throw error;
      await sleep(10_000 * attempt);
    }
  }
}

async function everyPage(read) {
  const rows = [];
  for (let page = 1; ; page++) {
    const { rows: found, pages } = await read(page);
    rows.push(...found);
    if (page >= pages) return rows;
  }
}

async function download() {
  mkdirSync("data/brochure", { recursive: true });
  const copy = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : { schools: null, courses: {} };
  // Written beside and renamed, so a stopped run never leaves half a file.
  const save = () => {
    writeFileSync(`${FILE}.part`, JSON.stringify(copy));
    renameSync(`${FILE}.part`, FILE);
  };

  copy.schools ??= await everyPage(async (page) => {
    const { institutions, pages } = await findInstitutions("", { page, fetcher: politely });
    return { rows: institutions, pages };
  });
  save();

  const left = copy.schools.filter((school) => !copy.courses[school.id]);
  console.log(`${copy.schools.length} schools, ${left.length} still to read`);
  for (const [i, school] of left.entries()) {
    copy.courses[school.id] = await everyPage(async (page) => {
      const { courses, pages } = await findCourses(school.id, "", { page, fetcher: politely });
      return { rows: courses, pages };
    });
    save();
    console.log(`${i + 1}/${left.length} ${school.name}: ${copy.courses[school.id].length}`);
  }
  console.log("Done");
}

/**
 * Writes the copy as plain files the site serves itself: one list of schools, one file per school and one file per
 * remark. JAMB's long faculty remarks repeat across courses and schools, so each is kept once.
 */
function pack() {
  const copy = JSON.parse(readFileSync(FILE, "utf8"));
  const missing = copy.schools.filter((school) => !copy.courses[school.id]);
  if (missing.length) throw new Error(`${missing.length} schools are not read yet: run brochure:fetch`);

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(`${OUT}/notes`, { recursive: true });
  /** Remark text to its file number, across all schools. 0 means none. */
  const notes = new Map([["", 0]]);
  const note = (value) => {
    const text = value.replace(/&sq;/g, "’").replace(/Â[^\S\n]*/g, " ").replace(/[^\S\n]{2,}/g, " ").trim();
    if (!notes.has(text)) {
      writeFileSync(`${OUT}/notes/${notes.size}.json`, JSON.stringify(text));
      notes.set(text, notes.size);
    }
    return notes.get(text);
  };
  const schools = [...new Map(copy.schools.map((s) => [s.id, [s.id, s.name, s.state]])).values()];
  writeFileSync(`${OUT}/schools.json`, JSON.stringify(schools));
  let bytes = 0;
  let courses = 0;
  for (const [id] of schools) {
    const texts = [""];
    const seen = new Map([["", 0]]);
    const at = (value) => {
      const text = value.replace(/&sq;/g, "’").replace(/Â[^\S\n]*/g, " ").replace(/[^\S\n]{2,}/g, " ").trim();
      if (!seen.has(text)) seen.set(text, texts.push(text) - 1);
      return seen.get(text);
    };
    const rows = [...new Map(copy.courses[id].map((c) => [c.id, c])).values()]
      .sort((a, b) => a.course.localeCompare(b.course))
      .map((c) => [c.id, c.course, at(c.utmeSubjects), at(c.olevel), at(c.directEntry), note(c.remarks), c.updated]);
    const json = JSON.stringify({ texts, courses: rows });
    writeFileSync(`${OUT}/${id}.json`, json);
    bytes += json.length;
    courses += rows.length;
  }
  console.log(`${schools.length} schools, ${courses} courses, ${notes.size - 1} remarks, ${(bytes / 1e6).toFixed(1)} MB in ${OUT}`);
}

if (process.argv[2] === "pack") pack();
else await download();
