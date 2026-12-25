"use client";

// The full-screen layout the lessons use, for set texts and the JAMB novel: one card at a time, then questions.

import Link from "next/link";
import { ChevronLeft, X, Zap } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Options } from "@/components/novel/options";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type DeckQuestion = { question: string; options: string[]; answer: number; why: string; extract?: string | null; past?: string | null };
export type DeckSlide = { heading: string; body: ReactNode };

type ShellProps = { closeHref: string; frac: number; xp?: number; eyebrow: string; title: string; step: string | number; footer?: ReactNode; children: ReactNode };

/** Close button, progress bar and XP on top; one scrolling card; the buttons at the bottom. */
export function DeckShell({ closeHref, frac, xp, eyebrow, title, step, footer, children }: ShellProps) {
  const card = useRef<HTMLDivElement>(null);
  const pct = Math.round(frac * 100);

  useEffect(() => {
    card.current?.scrollTo({ top: 0 });
  }, [step]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <header className="mx-auto flex w-full max-w-3xl items-center gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <Link href={closeHref} aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground">
          <X className="size-6" aria-hidden />
        </Link>
        <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-4 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.max(pct, 4)}%` }} />
        </div>
        {xp ? (
          <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-gold-soft px-3 font-display text-sm font-semibold text-gold-ink">
            <Zap className="size-4 fill-gold text-gold-edge" aria-hidden />
            {xp} XP
          </span>
        ) : null}
      </header>

      <div className="mx-auto w-full max-w-3xl px-4 pb-2">
        <p className="truncate font-display text-xs font-semibold tracking-wide text-sky">{eyebrow.toUpperCase()}</p>
        <h1 className="truncate font-display text-xl leading-tight font-semibold">{title}</h1>
      </div>

      <div ref={card} className="mx-auto min-h-0 w-full max-w-3xl flex-1 overflow-y-auto px-3 pb-2">
        <div className="game-card min-h-full p-5">{children}</div>
      </div>

      {footer ? <div className="mx-auto flex w-full max-w-3xl gap-2 px-3 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div> : null}
    </div>
  );
}

function BackButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <Button variant="outline" size="xl" aria-label="Back" disabled={disabled} onClick={onClick} className="w-14 shrink-0 px-0">
      <ChevronLeft aria-hidden />
    </Button>
  );
}

function Question({ q, picked, onPick }: { q: DeckQuestion; picked: number | undefined; onPick: (i: number) => void }) {
  return (
    <div className="flex flex-col gap-4">
      {q.past ? <p className="self-start rounded-full bg-gold-soft px-3 py-1 text-xs font-bold text-gold-ink">{q.past}</p> : null}
      {q.extract ? <blockquote className="rounded-2xl border-l-4 border-primary bg-muted px-4 py-3 font-serif text-[1.05rem] leading-relaxed whitespace-pre-line italic">{q.extract}</blockquote> : null}
      <h2 className="text-xl leading-snug font-semibold">{q.question}</h2>
      <Options question={q} picked={picked} reveal={picked !== undefined} onPick={onPick} />
      {picked !== undefined ? (
        <p role="status" className={cn("rounded-2xl p-3.5 font-semibold", picked === q.answer ? "bg-success-soft text-primary" : "bg-danger-soft text-destructive")}>
          {picked === q.answer ? "Correct. " : "Not this one. "}
          {q.why}
        </p>
      ) : null}
    </div>
  );
}

export function Missed({ questions }: { questions: DeckQuestion[] }) {
  if (questions.length === 0) return null;
  return (
    <details className="mt-5 rounded-2xl border-2 p-4 text-left">
      <summary className="min-h-6 cursor-pointer font-display font-semibold">See what I missed ({questions.length})</summary>
      <ul className="mt-3 flex flex-col gap-3">
        {questions.map((q, i) => (
          <li key={i}>
            {q.extract ? <p className="text-sm whitespace-pre-line italic">{q.extract}</p> : null}
            <p className="font-semibold">{q.question}</p>
            <p className="text-sm font-semibold text-primary">Answer: {q.options[q.answer]}</p>
            <p className="text-sm text-muted-foreground">{q.why}</p>
          </li>
        ))}
      </ul>
    </details>
  );
}

type LessonProps = {
  closeHref: string;
  eyebrow: string;
  title: string;
  slides: DeckSlide[];
  questions: DeckQuestion[];
  xp: number;
  /** Called once, with the number correct, when the last question is left. */
  onFinish: (correct: number) => void;
  /** What sits under the score on the last screen: the next thing to do. */
  after: ReactNode;
  /** A line under the score, such as the XP earned. */
  note?: ReactNode;
};

/** The reading cards, then the questions, then the score. With no questions, the last card leads straight to `after`. */
export function LessonDeck({ closeHref, eyebrow, title, slides, questions, xp, onFinish, after, note }: LessonProps) {
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const total = slides.length + questions.length;
  const done = at >= total;
  const slide = slides[at];
  const index = at - slides.length;
  const question = questions[index];
  const picked = picks[index];
  const missed = questions.filter((q, i) => picks[i] !== q.answer);

  function next() {
    if (at + 1 === total && questions.length > 0) onFinish(questions.length - missed.length);
    setAt(at + 1);
  }

  return (
    <DeckShell
      closeHref={closeHref}
      frac={(at + 1) / (total + 1)}
      xp={questions.length > 0 ? xp : undefined}
      eyebrow={eyebrow}
      title={title}
      step={at}
      footer={
        done ? null : (
          <>
            <BackButton disabled={at === 0} onClick={() => setAt(at - 1)} />
            <Button size="xl" className="flex-1" disabled={!!question && picked === undefined} onClick={next}>
              {at + 1 === total ? "Finish" : at + 1 === slides.length ? "Answer questions" : "Continue"}
            </Button>
          </>
        )
      }
    >
      {done ? (
        <div className="text-center">
          {questions.length > 0 ? (
            <>
              <p className="mt-4 font-display text-5xl font-semibold text-primary">
                {questions.length - missed.length} of {questions.length}
              </p>
              {note}
              <Missed questions={missed} />
            </>
          ) : (
            <p className="mt-4 font-display text-2xl font-semibold">You have finished this part</p>
          )}
          <div className="mt-6 flex flex-col gap-3">{after}</div>
        </div>
      ) : slide ? (
        <>
          <h2 className="mb-3 font-display text-2xl leading-tight font-semibold">{slide.heading}</h2>
          {slide.body}
        </>
      ) : question ? (
        <>
          <p className="mb-3 text-sm font-bold text-muted-foreground">
            Question {index + 1} of {questions.length}
          </p>
          <Question q={question} picked={picked} onPick={(i) => setPicks((p) => ({ ...p, [index]: i }))} />
        </>
      ) : null}
    </DeckShell>
  );
}

/** A practice round in the same layout: each answer is marked at once. */
export function PracticeDeck({ closeHref, eyebrow, questions, again }: { closeHref: string; eyebrow: string; questions: DeckQuestion[]; again: () => void }) {
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const done = at >= questions.length;
  const question = questions[at];
  const missed = questions.filter((q, i) => picks[i] !== q.answer);

  return (
    <DeckShell
      closeHref={closeHref}
      frac={(at + 1) / (questions.length + 1)}
      eyebrow={eyebrow}
      title="Practice questions"
      step={at}
      footer={
        done ? null : (
          <>
            <BackButton disabled={at === 0} onClick={() => setAt(at - 1)} />
            <Button size="xl" className="flex-1" disabled={picks[at] === undefined} onClick={() => setAt(at + 1)}>
              {at + 1 === questions.length ? "Finish" : "Next question"}
            </Button>
          </>
        )
      }
    >
      {done ? (
        <div className="text-center">
          <p className="mt-4 font-display text-5xl font-semibold text-primary">
            {questions.length - missed.length} of {questions.length}
          </p>
          <Missed questions={missed} />
          <div className="mt-6 flex flex-col gap-3">
            <Button variant="gold" size="xl" className="w-full" onClick={again}>
              Another round
            </Button>
            <Link href={closeHref} className={cn(buttonVariants({ variant: "outline", size: "xl" }), "w-full")}>
              Done
            </Link>
          </div>
        </div>
      ) : question ? (
        <>
          <p className="mb-3 text-sm font-bold text-muted-foreground">
            Question {at + 1} of {questions.length}
          </p>
          <Question q={question} picked={picks[at]} onPick={(i) => setPicks((p) => ({ ...p, [at]: i }))} />
        </>
      ) : null}
    </DeckShell>
  );
}

/** "Practice questions": pick 5 or 10, then Practise. `base` is the route up to the count, for example ".../practice/all". */
export function PracticeCard({ base, from }: { base: string; from: string }) {
  const [count, setCount] = useState(10);
  return (
    <section className="game-card mt-4 p-4">
      <h2 className="font-display text-xl font-semibold">Practice questions</h2>
      <p className="text-sm text-muted-foreground">{from}</p>
      <p id="count-label" className="mt-3 text-sm font-bold">
        Number of questions
      </p>
      <div role="group" aria-labelledby="count-label" className="mt-1.5 flex gap-2">
        {[5, 10].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={count === n}
            onClick={() => setCount(n)}
            className={cn(
              "h-12 flex-1 rounded-2xl border-2 border-b-[5px] font-display text-lg font-semibold transition-colors",
              count === n ? "border-primary bg-success-soft text-primary" : "bg-card hover:bg-muted",
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <Link href={`${base}-${count}`} className={cn(buttonVariants({ variant: "gold", size: "xl" }), "mt-3 w-full")}>
        Practise
      </Link>
    </section>
  );
}

/** Paragraph text inside a reading card. */
export const prose = "text-[1.08rem] leading-[1.75]";

export function Points({ items }: { items: string[] }) {
  return (
    <ul className={cn("flex list-disc flex-col gap-3 pl-5 marker:text-primary", prose)}>
      {items.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
  );
}

export function Terms({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="flex flex-col gap-4">
      {rows.map(([term, meaning]) => (
        <div key={term}>
          <dt className="font-display text-lg leading-snug font-semibold">{term}</dt>
          <dd className="leading-relaxed text-muted-foreground">{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}
