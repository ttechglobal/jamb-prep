"use client";

import { ChevronLeft, ChevronRight, Lightbulb, Pause, Play, RotateCcw, TriangleAlert } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { KPAnim, KPBlock, KPChoice, KPLesson } from "@/lib/read/keypoints";
import { cn } from "@/lib/utils";

/**
 * A Read & Learn lesson in this app's own look. The lesson arrives as plain data (sections of blocks), so nothing here
 * depends on how EXL styles its own page. One part at a time: each section, then a last part with the summary and
 * practice. A section's quick checks have to be answered before moving on, as in EXL's reader.
 */
export function KeypointsReader({
  lesson,
  finished,
  onProgress,
  onFinish,
}: {
  lesson: KPLesson;
  finished: boolean;
  onProgress: (fraction: number) => void;
  onFinish: () => void;
}) {
  const hasWrap = lesson.practice.length > 0 || lesson.remember.length > 0;
  const total = lesson.sections.length + (hasWrap ? 1 : 0);
  const [part, setPart] = useState(0);
  const [answered, setAnswered] = useState<Set<string>>(new Set());
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onProgress(part / total);
    scroller.current?.scrollTo({ top: 0 });
  }, [part, total, onProgress]);

  const section = lesson.sections[part];
  const isWrap = !section;
  const last = part === total - 1;
  const gates = section ? section.blocks.flatMap((b, i) => (b.type === "check" ? [`${part}:${i}`] : [])) : [];
  const waiting = gates.filter((k) => !answered.has(k)).length;
  const markDone = useCallback((key: string) => setAnswered((a) => (a.has(key) ? a : new Set(a).add(key))), []);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 lg:px-1">
        <p className="mt-1 text-xs font-semibold text-muted-foreground">
          Part {part + 1} of {total}
        </p>

        {section ? (
          <article key={part}>
            <h2 className="mt-1 text-2xl leading-tight font-semibold">{section.title}</h2>
            <div className="mt-4 flex flex-col gap-4">
              {section.blocks.map((b, i) => (
                <Block key={i} block={b} done={answered.has(`${part}:${i}`)} onDone={() => markDone(`${part}:${i}`)} />
              ))}
            </div>
          </article>
        ) : (
          <Wrap lesson={lesson} />
        )}
      </div>

      {!finished ? (
        <div className="shrink-0 border-t-2 bg-background px-1 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:px-0">
          {waiting > 0 ? (
            <p className="mb-2 text-center text-sm text-muted-foreground">{waiting > 1 ? "Answer the questions to continue." : "Answer the question to continue."}</p>
          ) : null}
          <div className="flex gap-2">
            <Button variant="outline" size="xl" aria-label="Previous part" disabled={part === 0} onClick={() => setPart(part - 1)} className="w-14 shrink-0 px-0">
              <ChevronLeft aria-hidden />
            </Button>
            {last ? (
              <Button size="xl" variant="gold" className="flex-1" disabled={waiting > 0} onClick={onFinish}>
                I have finished this lesson
              </Button>
            ) : (
              <Button size="xl" className="flex-1" disabled={waiting > 0} onClick={() => setPart(part + 1)}>
                {isWrap ? "Finish" : "Continue"} <ChevronRight aria-hidden />
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* Blocks ------------------------------------------------------------------------------------------------- */

function Block({ block, done, onDone }: { block: KPBlock; done: boolean; onDone: () => void }) {
  switch (block.type) {
    case "text":
      return <Rich text={block.text} />;
    case "watchout":
      return (
        <div className="flex gap-3 rounded-2xl bg-flame-soft p-3.5">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-flame" aria-hidden />
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-flame">Watch out</p>
            <Rich text={block.text} className="text-[0.97rem]" />
          </div>
        </div>
      );
    case "table":
      return <DataTable head={block.head} rows={block.rows} />;
    case "figure":
      return <Figure block={block} />;
    case "example":
      return <Example block={block} />;
    case "check":
      return (
        <section aria-label="Quick check" className="game-card border-sky/30 p-4">
          <p className="mb-2 inline-flex items-center gap-1.5 font-display text-sm font-semibold text-sky">
            <Lightbulb className="size-4" aria-hidden /> Quick check
          </p>
          <MultipleChoice question={block.question} choices={block.choices} initiallyDone={done} onDone={onDone} />
        </section>
      );
  }
}

/** Paragraphs split on blank lines, "- " and "1." lines as lists, and **bold** terms. Maths arrives as plain symbols. */
function Rich({ text, className }: { text: string; className?: string }) {
  const paragraphs = text.split(/\n{2,}/);
  return (
    <div className={cn("flex flex-col gap-3 text-[1.05rem] leading-[1.7]", className)}>
      {paragraphs.map((p, i) => {
        const lines = p.split("\n");
        if (lines.every((l) => /^\s*-\s/.test(l))) {
          return (
            <ul key={i} className="ml-5 list-disc space-y-1 marker:text-primary">
              {lines.map((l, j) => (
                <li key={j}>{bold(l.replace(/^\s*-\s/, ""))}</li>
              ))}
            </ul>
          );
        }
        if (lines.every((l) => /^\s*\d+[.)]\s/.test(l))) {
          return (
            <ol key={i} className="ml-5 list-decimal space-y-1 marker:font-semibold marker:text-primary">
              {lines.map((l, j) => (
                <li key={j}>{bold(l.replace(/^\s*\d+[.)]\s/, ""))}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 ? <br /> : null}
                {bold(l)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function bold(text: string) {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-bold">
        {part}
      </strong>
    ) : (
      part
    ),
  );
}

function DataTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="game-card overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-left text-[0.97rem]">
        {head.length > 0 ? (
          <thead>
            <tr className="bg-secondary text-secondary-foreground">
              {head.map((h, i) => (
                <th key={i} scope="col" className="px-3.5 py-2.5 font-display font-semibold">
                  {bold(h)}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t-2">
              {r.map((c, j) => (
                <td key={j} className={cn("px-3.5 py-2.5", j === 0 && "font-semibold")}>
                  {bold(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A worked example: the question first, the working and answer when the student asks for them. */
function Example({ block }: { block: Extract<KPBlock, { type: "example" }> }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label={block.label} className="game-card p-4">
      <p className="font-display text-sm font-semibold text-sky">{block.label}</p>
      <p className="mt-1 text-[1.05rem] leading-[1.6] font-semibold">{bold(block.question)}</p>
      {open ? (
        <div className="mt-3">
          {block.steps.length > 0 ? (
            <ol className="ml-5 list-decimal space-y-1.5 leading-[1.6] marker:font-semibold marker:text-primary">
              {block.steps.map((s, i) => (
                <li key={i}>{bold(s)}</li>
              ))}
            </ol>
          ) : null}
          <p className="mt-3 inline-block rounded-xl bg-success-soft px-3 py-1.5 font-display font-semibold text-secondary-foreground">Answer: {block.answer}</p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-3 min-h-11 rounded-xl bg-secondary px-4 font-display text-[0.95rem] font-semibold text-secondary-foreground transition-colors hover:bg-accent"
        >
          Show the working
        </button>
      )}
    </section>
  );
}

/** Options A, B, C. A wrong pick shows why and stays marked; the right pick finishes the question. */
function MultipleChoice({
  question,
  choices,
  solution,
  initiallyDone = false,
  onDone,
}: {
  question: string;
  choices: KPChoice[];
  solution?: string;
  initiallyDone?: boolean;
  onDone?: () => void;
}) {
  const right = choices.findIndex((c) => c.correct);
  const [picked, setPicked] = useState<number[]>(initiallyDone && right >= 0 ? [right] : []);
  const won = picked.includes(right);
  const lastPick = picked[picked.length - 1];

  function choose(i: number) {
    if (won || picked.includes(i)) return;
    setPicked((p) => [...p, i]);
    if (choices[i].correct) onDone?.();
  }

  return (
    <div>
      <p className="text-[1.05rem] leading-[1.6] font-semibold">{bold(question)}</p>
      <ul className="mt-3 flex flex-col gap-2">
        {choices.map((c, i) => {
          const isPicked = picked.includes(i);
          const state = isPicked ? (c.correct ? "right" : "wrong") : won && c.correct ? "right" : "none";
          return (
            <li key={i}>
              <button
                type="button"
                disabled={won || isPicked}
                aria-pressed={isPicked}
                onClick={() => choose(i)}
                className={cn(
                  "flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left transition-colors disabled:cursor-default",
                  state === "none" && "bg-card hover:bg-muted",
                  state === "right" && "border-primary bg-success-soft",
                  state === "wrong" && "border-destructive/40 bg-danger-soft",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-lg font-display text-sm font-semibold",
                    state === "right" ? "bg-primary text-primary-foreground" : state === "wrong" ? "bg-destructive text-white" : "bg-muted text-muted-foreground",
                  )}
                >
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="min-w-0 flex-1 leading-snug">{c.text}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {lastPick !== undefined && choices[lastPick].feedback ? (
        <p role="status" className={cn("mt-2.5 text-[0.97rem] leading-snug font-medium", choices[lastPick].correct ? "text-primary" : "text-destructive")}>
          {choices[lastPick].feedback}
        </p>
      ) : null}
      {won && solution ? (
        <p className="mt-2 rounded-xl bg-muted px-3 py-2 text-[0.97rem] leading-snug">
          <span className="font-semibold">Worked solution: </span>
          {bold(solution)}
        </p>
      ) : null}
    </div>
  );
}

/** The last part: the lesson in a few lines, then practice questions that do not hold anyone up. */
function Wrap({ lesson }: { lesson: KPLesson }) {
  return (
    <article>
      <h2 className="mt-1 text-2xl leading-tight font-semibold">Remember and try it</h2>
      {lesson.remember ? (
        <section aria-label="Remember" className="mt-4 rounded-2xl bg-secondary p-4">
          <p className="font-display text-sm font-semibold text-primary">Remember</p>
          <Rich text={lesson.remember} className="mt-1 text-secondary-foreground" />
        </section>
      ) : null}
      {lesson.practice.length > 0 ? (
        <section aria-label="Practice" className="mt-5">
          <h3 className="font-display text-lg font-semibold">Try these</h3>
          <ol className="mt-2 flex flex-col gap-3">
            {lesson.practice.map((q, i) => (
              <li key={i} className="game-card p-4">
                <p className="mb-1 font-display text-xs font-semibold text-muted-foreground">
                  Question {i + 1}
                  {q.level ? ` · ${q.level.replace("-", " ")}` : ""}
                </p>
                <MultipleChoice question={q.question} choices={q.choices} solution={q.solution} />
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </article>
  );
}

/* Figures ------------------------------------------------------------------------------------------------ */

function animValue(keys: KPAnim["parts"][number]["keys"], t: number, name: "x" | "y" | "rot" | "p", fallback: number): number {
  const ks = keys.filter((k) => k[name] != null);
  if (ks.length === 0) return fallback;
  if (t <= ks[0].t) return ks[0][name]!;
  for (let i = 1; i < ks.length; i++) {
    if (t <= ks[i].t) {
      const a = ks[i - 1];
      const b = ks[i];
      const s = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
      return a[name]! + (b[name]! - a[name]!) * s;
    }
  }
  return ks[ks.length - 1][name]!;
}

/**
 * A drawing from the lesson. Tapping a part (or its button) shows that part and hides the others; an animated one
 * has a play button. The drawing itself is cleaned SVG from the server and is drawn in this app's font.
 */
function Figure({ block }: { block: Extract<KPBlock, { type: "figure" }> }) {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => ({ __html: block.svg }), [block.svg]);
  const [pick, setPick] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const pos = useRef(block.anim?.poster ?? 0);
  const animParts = useRef<{ el: SVGGraphicsElement; p: KPAnim["parts"][number]; len?: number }[]>([]);
  const { interact, anim } = block;

  // Parts of the drawing that appear and disappear.
  useEffect(() => {
    const svg = host.current?.querySelector("svg");
    if (!svg || !interact) return;
    const ids = [...(interact.start ?? []), ...(interact.replaces ?? []), ...interact.choices.flatMap((c) => c.show)];
    const set = (list: string[], on: boolean) =>
      list.forEach((id) => {
        const el = svg.querySelector<SVGElement>(`[data-part="${CSS.escape(id)}"]`);
        if (el) el.style.display = on ? "inline" : "none";
      });
    set(ids, false);
    const chosen = interact.choices.find((c) => c.id === pick);
    set(chosen ? chosen.show : (interact.start ?? []), true);
  }, [pick, interact]);

  // Tapping a part of the drawing works like its button.
  useEffect(() => {
    const svg = host.current?.querySelector("svg");
    if (!svg || !interact) return;
    const cleanups: (() => void)[] = [];
    svg.querySelectorAll<SVGElement>("[data-choice]").forEach((el) => {
      const id = el.getAttribute("data-choice") ?? "";
      const onClick = () => setPick((p) => (p === id ? null : id));
      el.style.cursor = "pointer";
      el.addEventListener("click", onClick);
      cleanups.push(() => el.removeEventListener("click", onClick));
    });
    return () => cleanups.forEach((f) => f());
  }, [interact]);

  const apply = useCallback(
    (t: number) => {
      for (const o of animParts.current) {
        const k = o.p.keys;
        o.el.setAttribute(
          "transform",
          `translate(${animValue(k, t, "x", 0)} ${animValue(k, t, "y", 0)}) rotate(${animValue(k, t, "rot", 0)} ${o.p.cx ?? 0} ${o.p.cy ?? 0})`,
        );
        if (o.len != null) o.el.style.strokeDashoffset = String(o.len * (1 - animValue(k, t, "p", 1)));
      }
    },
    [],
  );

  // Finds the moving parts of an animated drawing and puts it at its resting frame.
  useEffect(() => {
    const svg = host.current?.querySelector("svg");
    if (!svg || !anim) return;
    animParts.current = anim.parts.flatMap((p) => {
      const el = svg.querySelector<SVGGraphicsElement & Partial<SVGGeometryElement>>(`[data-part="${CSS.escape(p.id)}"]`);
      if (!el) return [];
      const o: { el: SVGGraphicsElement; p: KPAnim["parts"][number]; len?: number } = { el, p };
      if (p.keys.some((k) => k.p != null) && typeof el.getTotalLength === "function") {
        o.len = el.getTotalLength();
        el.style.strokeDasharray = `${o.len} ${o.len}`;
      }
      return [o];
    });
    apply(pos.current);
  }, [anim, apply]);

  // The run itself.
  useEffect(() => {
    if (!playing || !anim) return;
    let last = 0;
    let id = 0;
    const tick = (ts: number) => {
      if (!last) last = ts;
      pos.current += (ts - last) / 1000 / anim.dur;
      last = ts;
      if (pos.current >= 1) {
        if (anim.loop) pos.current %= 1;
        else {
          pos.current = 1;
          apply(1);
          setPlaying(false);
          setEnded(true);
          return;
        }
      }
      apply(pos.current);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, anim, apply]);

  function toggle() {
    if (!anim) return;
    if (ended) {
      pos.current = anim.poster ?? 0;
      setEnded(false);
    }
    setPlaying((p) => !p);
  }

  return (
    <figure className="game-card p-3">
      <div
        ref={host}
        role="img"
        aria-label={block.alt}
        className="kp-figure mx-auto max-w-xl [&>svg]:h-auto [&>svg]:w-full"
        dangerouslySetInnerHTML={html}
      />
      {interact ? (
        <div className="mt-2">
          {interact.hint ? <p className="mb-1.5 text-center text-sm text-muted-foreground">{interact.hint}</p> : null}
          <div className="flex flex-wrap justify-center gap-2">
            {interact.choices.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={pick === c.id}
                onClick={() => setPick(pick === c.id ? null : c.id)}
                className={cn(
                  "min-h-10 rounded-full border-2 px-4 font-display text-sm font-semibold transition-colors",
                  pick === c.id ? "border-primary bg-secondary text-primary" : "bg-card text-muted-foreground hover:bg-muted",
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {anim ? (
        <div className="mt-2 flex justify-center">
          <button
            type="button"
            onClick={toggle}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-secondary px-4 font-display text-sm font-semibold text-secondary-foreground transition-colors hover:bg-accent"
          >
            {playing ? <Pause className="size-4" aria-hidden /> : ended ? <RotateCcw className="size-4" aria-hidden /> : <Play className="size-4 fill-current" aria-hidden />}
            {playing ? "Pause" : ended ? "Play again" : "Play the animation"}
          </button>
        </div>
      ) : null}
    </figure>
  );
}
