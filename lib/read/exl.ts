import "server-only";
import { cacheLife } from "next/cache";
import { SUBJECTS } from "@/lib/catalog";
import type { Inline, Mark } from "@/lib/content/types";
import type { KPAnim, KPBlock, KPChoice, KPLesson, KPQuestion, KPSection } from "./keypoints";
import type { ReadBlock, ReadCatalogue, ReadLesson, ReadLessonSummary, ReadSection, ReadSubject } from "./types";

/**
 * EXL Learn is the source of every note. Whatever it has published shows up here: new lessons, topics and
 * subjects need no change in this app. Responses are cached for a minute or so, then fetched again.
 */
const BASE = (process.env.EXL_API_BASE || "https://exllearn.vercel.app").replace(/\/$/, "");

async function exl(path: string) {
  const res = await fetch(`${BASE}${path}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`EXL ${res.status}`);
  return res.json();
}

/** The JAMB Prep subject that matches an EXL subject, by slug first and then by name. */
function jambSubject(slug: string, name: string): string | null {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  const hit = SUBJECTS.find((s) => s.slug === slug || norm(s.name) === norm(name) || norm(s.shortName) === norm(name));
  return hit?.id ?? null;
}

type RawLesson = { id: string; title: string; description?: string | null; estimatedMinutes?: number | null };
type RawTopic = { id: string; title: string; lessons?: RawLesson[]; subtopics?: RawTopic[] };

/** Every lesson under a topic, however deeply nested, each tagged with the topic it sits under. */
function lessonsOf(topic: RawTopic): ReadLessonSummary[] {
  const own = (topic.lessons ?? []).map((l) => ({
    id: l.id,
    title: l.title,
    description: l.description ?? "",
    minutes: l.estimatedMinutes ?? null,
    topicTitle: topic.title,
    format: "notes" as const,
  }));
  return [...own, ...(topic.subtopics ?? []).flatMap(lessonsOf)];
}

type RLLesson = { id: string; title: string; description?: string; subtopic?: string };
type RLTopic = { id: string; title: string; lessons: RLLesson[] };

/** The Read & Learn catalogue: subject -> topic -> ordered lessons, in the order EXL gives them. */
async function readAndLearnCatalogue(): Promise<ReadSubject[]> {
  const raw = await exl("/api/v1/read-and-learn");
  const subjects: ReadSubject[] = [];
  for (const s of raw.data.subjects as { id: string; name: string; topics: RLTopic[] }[]) {
    const topics = s.topics
      .map((t) => ({
        id: t.id,
        title: t.title,
        lessons: t.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          description: l.description ?? "",
          minutes: null,
          topicTitle: l.subtopic || t.title,
          format: "embed" as const,
        })),
      }))
      .filter((t) => t.lessons.length > 0);
    if (topics.length) subjects.push({ slug: s.id, name: s.name, subjectId: jambSubject(s.id, s.name), topics });
  }
  return subjects;
}

/** The older module lessons. Only used while the Read & Learn API is not live on the EXL address. */
async function legacyCatalogue(): Promise<ReadSubject[]> {
  const raw = await exl("/api/v1/catalogue");
  const subjects: ReadSubject[] = [];
  for (const s of raw.data as { slug: string; name: string; topics: RawTopic[] }[]) {
    const topics = s.topics
      .map((t) => ({ id: t.id, title: t.title, lessons: lessonsOf(t) }))
      .filter((t) => t.lessons.length > 0);
    if (topics.length) subjects.push({ slug: s.slug, name: s.name, subjectId: jambSubject(s.slug, s.name), topics });
  }
  return subjects;
}

export async function readCatalogue(): Promise<ReadCatalogue> {
  "use cache";
  cacheLife("minutes");
  try {
    return { subjects: await readAndLearnCatalogue() };
  } catch {
    return { subjects: await legacyCatalogue() };
  }
}

/** The page of one Read & Learn lesson, fetched once and reused. Served to the browser by our own route so access can be decided here. */
async function fetchEmbedHtml(id: string): Promise<string> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(`${BASE}/api/v1/read-and-learn/lessons/${id}/embed`);
  // A failure throws, so it is never cached: the next visit tries again.
  if (!res.ok) throw new Error(`EXL ${res.status}`);
  return res.text();
}

export async function readEmbedHtml(id: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  try {
    return await fetchEmbedHtml(id);
  } catch {
    return null;
  }
}

/**
 * A Read & Learn lesson as data, without EXL's page or styling. The drawings come as SVG text, so they are cleaned
 * here: no scripts, no event handlers, nothing that can reach outside the drawing. Fetched once and kept for hours.
 */
function cleanSvg(svg: string): string {
  const start = svg.indexOf("<svg");
  if (start < 0) return "";
  return svg
    .slice(start)
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<(iframe|object|embed|style)\b[\s\S]*?(<\/(iframe|object|embed|style)>|\/>)/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, "")
    // Only links to another part of the same drawing (#id) are kept.
    .replace(/(xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, "");
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

function kpChoices(v: unknown): KPChoice[] {
  return (Array.isArray(v) ? (v as Record<string, unknown>[]) : [])
    .map((c) => ({ text: str(c.text), correct: c.correct === true, feedback: str(c.feedback) }))
    .filter((c) => c.text);
}

type RawInteract = { hint?: string; start?: unknown; replaces?: unknown; choices?: { id?: unknown; label?: unknown; show?: unknown }[] };

function kpBlock(b: Record<string, unknown>): KPBlock | null {
  switch (b.type) {
    case "text":
      return str(b.text) ? { type: "text", text: str(b.text) } : null;
    case "watchout":
      return str(b.text) ? { type: "watchout", text: str(b.text) } : null;
    case "table":
      return { type: "table", head: strs(b.head), rows: (Array.isArray(b.rows) ? b.rows : []).map(strs) };
    case "figure": {
      const svg = cleanSvg(str(b.svg));
      if (!svg) return null;
      const i = b.interact as RawInteract | undefined;
      const anim = b.anim as { dur?: unknown; parts?: unknown } | undefined;
      return {
        type: "figure",
        alt: str(b.alt),
        svg,
        ...(i && Array.isArray(i.choices) && i.choices.length
          ? {
              interact: {
                hint: str(i.hint) || undefined,
                start: strs(i.start),
                replaces: strs(i.replaces),
                choices: i.choices.map((c) => ({ id: str(c.id), label: str(c.label), show: strs(c.show) })),
              },
            }
          : {}),
        ...(anim && typeof anim.dur === "number" && Array.isArray(anim.parts) ? { anim: anim as KPAnim } : {}),
      };
    }
    case "example":
      return { type: "example", label: str(b.label) || "Example", question: str(b.question), steps: strs(b.steps), answer: str(b.answer) };
    case "check": {
      const c = kpChoices(b.choices);
      return c.length ? { type: "check", question: str(b.question), choices: c } : null;
    }
    default:
      return null;
  }
}

async function fetchKeypoints(id: string): Promise<KPLesson | null> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(`${BASE}/api/v1/read-and-learn/lessons/${id}/content`, { headers: { accept: "application/json" } });
  // A missing lesson is an answer worth keeping. Any other failure throws, so it is never cached.
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`EXL ${res.status}`);
  const raw = (await res.json()) as { data?: { content?: Record<string, unknown> } };
  const c = raw.data?.content;
  // A lesson in a format this app cannot show yet is "no data", and the reader falls back to EXL's own page.
  if (!c || c.format !== "exl-keypoints-1" || !Array.isArray(c.sections)) return null;
  const sections: KPSection[] = (c.sections as Record<string, unknown>[])
    .map((s) => ({
      id: str(s.id),
      title: str(s.title),
      blocks: (Array.isArray(s.blocks) ? (s.blocks as Record<string, unknown>[]) : []).map(kpBlock).filter((x): x is KPBlock => x !== null),
    }))
    .filter((s) => s.blocks.length > 0);
  if (sections.length === 0) return null;
  const practice: KPQuestion[] = (Array.isArray(c.practice) ? (c.practice as Record<string, unknown>[]) : [])
    .map((q) => ({ level: str(q.level), question: str(q.question), choices: kpChoices(q.choices), solution: str(q.solution) }))
    .filter((q) => q.question && q.choices.length > 0);
  return { id, title: str(c.title), sections, practice, remember: str(c.remember) };
}

export async function readKeypoints(id: string): Promise<KPLesson | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return fetchKeypoints(id);
}

/* Lesson content --------------------------------------------------------------------------------------- */

const MARKS = new Set<Mark>(["bold", "italic", "underline", "double_underline", "highlight", "superscript", "subscript"]);

type RawInline = { type?: string; text?: string; marks?: string[]; expression?: string };

function inline(parts: unknown): Inline[] {
  if (typeof parts === "string") return [{ text: parts }];
  // Callout text arrives as one paragraph object that wraps the inline parts.
  if (parts && typeof parts === "object" && !Array.isArray(parts)) return inline((parts as { content?: unknown }).content);
  if (!Array.isArray(parts)) return [];
  const out: Inline[] = [];
  for (const p of parts as RawInline[]) {
    if (p.type === "math" && p.expression) out.push({ math: p.expression });
    else if (typeof p.text === "string") {
      const marks = (p.marks ?? []).filter((m): m is Mark => MARKS.has(m as Mark));
      out.push(marks.length ? { text: p.text, marks } : { text: p.text });
    }
  }
  return out;
}

type RawBlock = Record<string, unknown> & { type: string };

/** One block of a lesson as something the reader can show. Blocks it does not know are left out. */
function block(b: RawBlock): ReadBlock[] {
  switch (b.type) {
    case "concept": {
      const out: ReadBlock[] = [];
      const body = (b.body as { type?: string; content?: unknown; items?: unknown }[]) ?? [];
      const paragraphs = body.filter((x) => x.type === "paragraph" || x.content).map((x) => inline(x.content));
      if (paragraphs.length) out.push({ kind: "text", paragraphs });
      const terms = (b.keyTerms as { term: string; meaning: string }[]) ?? [];
      if (terms.length) out.push({ kind: "terms", terms });
      return out;
    }
    case "did_you_know":
      return [{ kind: "callout", tone: "know", title: (b.title as string) || "Did you know?", text: inline(b.text) }];
    case "common_mistake":
      return [{ kind: "callout", tone: "mistake", title: (b.title as string) || "Common mistake", text: inline(b.text) }];
    case "exam_tip":
      return [{ kind: "callout", tone: "tip", title: "Exam tip", text: inline(b.text) }];
    case "equation":
      return typeof b.expression === "string"
        ? [{ kind: "equation", tex: b.expression, caption: (b.caption as string) ?? "", explanation: (b.explanation as string) ?? "" }]
        : [];
    case "summary": {
      const out: ReadBlock[] = [];
      const key = (b.keyPoints as string[]) ?? [];
      if (key.length) out.push({ kind: "points", title: "Key points", items: key });
      const must = (b.mustRemember as string[] | string) ?? [];
      const mustItems = Array.isArray(must) ? must : [must];
      if (mustItems.filter(Boolean).length) out.push({ kind: "points", title: "Must remember", items: mustItems.filter(Boolean) });
      return out;
    }
    default:
      // Illustrations, quick checks and the closing knowledge check stay out of the notes.
      return [];
  }
}

export async function readLesson(id: string): Promise<ReadLesson | null> {
  "use cache";
  cacheLife("minutes");
  const { subjects } = await readCatalogue();
  for (const s of subjects) {
    for (const t of s.topics) {
      const l = t.lessons.find((x) => x.id === id);
      if (l?.format === "embed") {
        return {
          id,
          title: l.title,
          description: l.description,
          minutes: null,
          format: "embed",
          subjectSlug: s.slug,
          subjectId: s.subjectId,
          topicTitle: l.topicTitle,
          groupTitle: t.title,
          sections: [],
        };
      }
    }
  }
  let raw;
  try {
    raw = await exl(`/api/v1/lessons/${encodeURIComponent(id)}`);
  } catch (e) {
    // Only "no such lesson" is an answer worth keeping. Any other failure throws, so it is not cached.
    if (e instanceof Error && /(400|404)/.test(e.message)) return null;
    throw e;
  }
  const c = raw.content as {
    title: string;
    description?: string;
    subjectSlug?: string;
    parentSubtopic?: string;
    parentTopic?: string;
    estimatedMinutes?: number;
    steps: { id: string; title: string; kind: string; blocks: RawBlock[] }[];
  };
  const sections: ReadSection[] = c.steps
    .filter((s) => s.kind === "teaching" || s.kind === "summary")
    .map((s) => ({ id: s.id, title: s.title, blocks: s.blocks.flatMap(block) }))
    .filter((s) => s.blocks.length > 0);
  const slug = c.subjectSlug ?? "";
  return {
    id,
    title: c.title,
    description: c.description ?? "",
    minutes: c.estimatedMinutes ?? null,
    format: "notes",
    subjectSlug: slug,
    subjectId: jambSubject(slug, slug),
    topicTitle: c.parentSubtopic || c.parentTopic || "",
    groupTitle: c.parentTopic || "",
    sections,
  };
}
