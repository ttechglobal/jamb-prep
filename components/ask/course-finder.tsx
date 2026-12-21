"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { titleCase } from "@/lib/ask/respond";
import { findCourses as readCourses, findInstitutions } from "@/lib/ask/static";
import type { CourseRequirements, Institution } from "@/lib/ask/brochure";

const FIELD =
  "min-h-11 min-w-0 flex-1 rounded-xl border bg-background px-3.5 text-base outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/30";
const GO = "min-h-11 shrink-0 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const STEP = "min-h-10 rounded-xl border px-4 text-sm font-semibold disabled:opacity-40";

const DOWN = "The JAMB brochure is not answering. Try again in a few minutes.";

/** Pick a school, then a course, and read what JAMB's brochure asks for. */
export function CourseFinder() {
  const [school, setSchool] = useState("");
  const [schools, setSchools] = useState<Institution[] | null>(null);
  const [picked, setPicked] = useState<Institution | null>(null);
  const [course, setCourse] = useState("");
  const [courses, setCourses] = useState<CourseRequirements[] | null>(null);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch {
      setError(DOWN);
    } finally {
      setBusy(false);
    }
  }

  const findSchools = (event: React.FormEvent) => {
    event.preventDefault();
    if (school.trim().length < 2) return;
    void run(async () => {
      setPicked(null);
      setCourses(null);
      setSchools((await findInstitutions(school.trim())).institutions);
    });
  };

  const findCourses = (institution: Institution, nextPage = 1) =>
    run(async () => {
      const result = await readCourses(institution.id, course, nextPage);
      setCourses(result.courses);
      setPages(result.pages);
      setPage(nextPage);
    });

  return (
    <section aria-labelledby="finder-title">
      <h2 id="finder-title" className="text-lg font-semibold">
        Course requirements
      </h2>
      <p className="mt-0.5 text-sm text-muted-foreground">UTME subjects and O&apos;level for each school, from the JAMB brochure. Free.</p>

      <form onSubmit={findSchools} className="mt-3 flex gap-2">
        <input value={school} onChange={(e) => setSchool(e.target.value)} aria-label="School name" placeholder="School, e.g. UNILAG" className={FIELD} />
        <button type="submit" disabled={busy} className={GO}>
          Find
        </button>
      </form>

      {!picked && schools ? (
        schools.length ? (
          <ul className="mt-3 flex flex-col gap-2">
            {schools.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="flex min-h-12 w-full items-center gap-2 rounded-xl border bg-card px-3.5 py-2.5 text-left text-sm font-semibold hover:border-primary/50"
                  onClick={() => {
                    setPicked(s);
                    void findCourses(s);
                  }}
                >
                  <span className="min-w-0 flex-1">{titleCase(s.name)}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm">No school by that name. Try the full name.</p>
        )
      ) : null}

      {picked ? (
        <div className="mt-4">
          <p className="font-semibold">{titleCase(picked.name)}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void findCourses(picked);
            }}
            className="mt-2 flex gap-2"
          >
            <input value={course} onChange={(e) => setCourse(e.target.value)} aria-label="Course name" placeholder="Course, e.g. Law" className={FIELD} />
            <button type="submit" disabled={busy} className={GO}>
              Show
            </button>
          </form>

          {courses && !courses.length ? <p className="mt-3 text-sm">No course by that name at this school. Try a shorter word.</p> : null}
          <ul className="mt-3 flex flex-col divide-y">
            {courses?.map((c) => (
              <li key={c.id}>
                <details className="group py-1" open={courses.length === 1}>
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">{titleCase(c.course)}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground group-open:rotate-90" aria-hidden />
                  </summary>
                  <dl className="flex flex-col gap-3 pb-3 pt-1 text-sm">
                    <Fact label="UTME subjects" value={c.utmeSubjects || "Not listed in the brochure."} />
                    <Fact label="O'level" value={c.olevel} />
                    <Fact label="Direct Entry" value={c.directEntry} />
                    <Fact label="Note" value={c.remarks} />
                    {c.updated ? <p className="text-muted-foreground">JAMB last changed this on {c.updated}.</p> : null}
                  </dl>
                </details>
              </li>
            ))}
          </ul>

          {pages > 1 && courses ? (
            <div className="mt-3 flex items-center justify-between gap-2 text-sm">
              <button type="button" className={STEP} disabled={busy || page <= 1} onClick={() => void findCourses(picked, page - 1)}>
                Previous
              </button>
              <span>
                Page {page} of {pages}
              </span>
              <button type="button" className={STEP} disabled={busy || page >= pages} onClick={() => void findCourses(picked, page + 1)}>
                Next
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <p role="status" className="mt-3 text-sm empty:mt-0">
        {busy ? "Looking…" : error}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Confirm on{" "}
        <a href="https://ibass.jamb.gov.ng" target="_blank" rel="noreferrer" className="underline">
          IBASS
        </a>{" "}
        before you register.
      </p>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-wide text-primary">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line leading-relaxed">{value}</dd>
    </div>
  );
}
