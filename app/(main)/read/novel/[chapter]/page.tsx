"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { PremiumChapter } from "@/components/novel/novel-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePremium } from "@/hooks/use-premium";
import { useAppState } from "@/lib/app-state";
import { isChapterOpen, type NovelChapter, type NovelChapterRow, type NovelContent } from "@/lib/novel";
import { finishNovelChapter, getNovelChapter, getNovelList } from "@/lib/novel/client";
import { cn } from "@/lib/utils";

export default function NovelChapterPage() {
  const { chapter } = useParams<{ chapter: string }>();
  // A new chapter starts from the beginning.
  return <Chapter key={chapter} number={Number(chapter)} />;
}

/** One chapter in three parts: what happens, key points, then questions. */
function Chapter({ number }: { number: number }) {
  const premium = usePremium();
  const open = isChapterOpen(number, premium);
  const [chapters, setChapters] = useState<NovelChapterRow[] | null>(null);
  const [chapter, setChapter] = useState<NovelChapter | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getNovelList()
      .then((c) => live && setChapters(c))
      .catch(() => live && setError("network"));
    if (open && Number.isInteger(number)) {
      getNovelChapter(number)
        .then((c) => live && setChapter(c))
        .catch((e: Error) => live && setError(e.message));
    }
    return () => {
      live = false;
    };
  }, [number, open]);

  const row = chapters?.find((c) => c.number === number);

  if (chapters && !row) return <Notice title="There is no such chapter" />;
  if (!open || error === "premium_required") return row ? <PremiumChapter title={row.title} /> : <Loading />;
  if (error) return <Notice title="Couldn't load this chapter">Check your connection and try again.</Notice>;
  if (!chapter) return <Loading />;
  if (!chapter.content) return <Notice title={`Chapter ${number} is on the way`}>We are still writing these notes. Check back soon.</Notice>;

  return <Reader number={number} title={chapter.title} content={chapter.content} next={chapters?.find((c) => c.number === number + 1) ?? null} />;
}

function Reader({ number, title, content, next }: { number: number; title: string; content: NovelContent; next: NovelChapterRow | null }) {
  const premium = usePremium();
  const { progress, setProgress } = useAppState();
  const [part, setPart] = useState(1);
  const [question, setQuestion] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const [award, setAward] = useState<{ awarded: number } | null | undefined>(undefined);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [part, question, done]);

  const total = content.questions.length;
  const current = content.questions[question];
  const picked = picks[question];
  const correct = content.questions.filter((q, i) => picks[i] === q.answer).length;

  function finish() {
    setDone(true);
    setAward(undefined);
    void finishNovelChapter(number, correct).then((r) => {
      setAward(r);
      if (r && r.awarded > 0) setProgress({ ...progress, xp: progress.xp + r.awarded });
    });
  }

  if (done) {
    const missed = content.questions.map((q, i) => ({ q, i })).filter(({ q, i }) => picks[i] !== q.answer);
    return (
      <div className="mx-auto max-w-md text-center">
        <span aria-hidden className="mx-auto mt-4 grid size-24 place-items-center rounded-full border-b-8 border-primary/30 bg-success-soft text-primary">
          <Check className="size-12" strokeWidth={3} />
        </span>
        <h1 className="mt-4 text-3xl font-semibold">Chapter {number} done</h1>
        <p className="mt-1 font-display text-5xl font-semibold text-primary">
          {correct} of {total}
        </p>
        {award && award.awarded > 0 ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gold-soft px-4 py-1.5 font-display text-xl font-semibold text-gold-ink">
            <Zap className="size-5 fill-gold text-gold-edge" aria-hidden />+{award.awarded} XP
          </p>
        ) : award === null ? (
          <p className="mt-3 text-sm text-destructive">Your score wasn&apos;t saved. Check your connection.</p>
        ) : null}

        {missed.length > 0 ? (
          <details className="game-card mt-5 p-4 text-left">
            <summary className="min-h-6 cursor-pointer font-display font-semibold">See what I missed ({missed.length})</summary>
            <ul className="mt-3 flex flex-col gap-3">
              {missed.map(({ q, i }) => (
                <li key={i}>
                  <p className="font-semibold">{q.question}</p>
                  <p className="text-sm font-semibold text-primary">Answer: {q.options[q.answer]}</p>
                  <p className="text-sm text-muted-foreground">{q.why}</p>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        <div className="mt-5 flex flex-col gap-3">
          {next ? (
            <Link href={`/read/novel/${next.number}`} className={cn(buttonVariants({ variant: "gold", size: "xl" }), "w-full")}>
              {isChapterOpen(next.number, premium) ? `Read chapter ${next.number}` : `Chapter ${next.number} (Premium)`}
            </Link>
          ) : null}
          <Link href="/read/novel" className={cn(buttonVariants({ variant: "outline", size: "xl" }), "w-full")}>
            All chapters
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <Link href="/read/novel" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Chapters
        </Link>
        <p className="font-display text-xs font-semibold tracking-wide text-[#1D4ED8]">
          CHAPTER {number} · PART {part} OF 3
        </p>
        <h1 className="text-3xl leading-tight font-semibold">{title}</h1>
        <div aria-hidden className="mt-3 flex gap-1.5">
          {[1, 2, 3].map((i) => (
            <span key={i} className={cn("h-2 flex-1 rounded-full", i <= part ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
      </div>

      {part === 1 ? (
        <>
          {content.story.map((s) => (
            <section key={s.heading}>
              <h2 className="font-display text-lg font-semibold">{s.heading}</h2>
              <p className="mt-1 text-[1.05rem] leading-[1.7]">{s.text}</p>
            </section>
          ))}
          <Button size="xl" className="mt-1 w-full" onClick={() => setPart(2)}>
            Key points
          </Button>
        </>
      ) : null}

      {part === 2 ? (
        <>
          <section className="game-card p-4">
            <h2 className="font-display text-sm font-semibold tracking-wide text-muted-foreground">REMEMBER THESE</h2>
            <ul className="mt-2 flex flex-col gap-2.5">
              {content.points.map((p) => (
                <li key={p} className="flex gap-2.5">
                  <Check className="mt-0.5 size-5 shrink-0 text-primary" strokeWidth={3} aria-hidden />
                  <span className="leading-snug">{p}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="game-card p-4">
            <h2 className="font-display text-sm font-semibold tracking-wide text-muted-foreground">WHO IS WHO</h2>
            <dl className="mt-2 flex flex-col gap-1.5">
              {content.who.map((w) => (
                <div key={w.name} className="leading-snug">
                  <dt className="inline font-bold">{w.name}: </dt>
                  <dd className="inline">{w.what}</dd>
                </div>
              ))}
            </dl>
          </section>
          {content.sayings?.length ? (
            <section className="game-card p-4">
              <h2 className="font-display text-sm font-semibold tracking-wide text-muted-foreground">SAYINGS AND WHO SAID THEM</h2>
              <ul className="mt-2 flex flex-col gap-2.5">
                {content.sayings.map((s) => (
                  <li key={s.said} className="leading-snug">
                    <span className="font-bold">{s.who}: </span>
                    {s.said}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <p className="rounded-2xl bg-[#DBEAFE] p-3.5 font-semibold text-[#1E3A8A]">Lesson of the chapter: {content.lesson}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="xl" onClick={() => setPart(1)}>
              Back
            </Button>
            <Button variant="gold" size="xl" className="flex-1" onClick={() => setPart(3)}>
              Answer questions
            </Button>
          </div>
        </>
      ) : null}

      {part === 3 && current ? (
        <>
          <p className="text-sm font-bold text-muted-foreground">
            Question {question + 1} of {total}
          </p>
          <h2 className="-mt-2 text-xl leading-snug font-semibold">{current.question}</h2>
          <ul className="flex flex-col gap-2.5">
            {current.options.map((o, i) => {
              const state = picked === undefined ? "none" : i === current.answer ? "right" : i === picked ? "wrong" : "none";
              return (
                <li key={o}>
                  <button
                    type="button"
                    disabled={picked !== undefined}
                    aria-pressed={picked === i}
                    onClick={() => setPicks((p) => Object.assign([...p], { [question]: i }))}
                    className={cn(
                      "flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-b-[5px] px-3 py-2 text-left font-semibold transition-colors disabled:cursor-default",
                      state === "none" && "bg-card enabled:hover:bg-muted",
                      state === "right" && "border-primary bg-success-soft",
                      state === "wrong" && "border-destructive bg-danger-soft",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-xl font-display",
                        state === "right" ? "bg-primary text-primary-foreground" : state === "wrong" ? "bg-destructive text-white" : "bg-muted",
                      )}
                    >
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="min-w-0 flex-1 leading-snug">{o}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {picked !== undefined ? (
            <>
              <p role="status" className={cn("rounded-2xl p-3.5 font-semibold", picked === current.answer ? "bg-success-soft text-primary" : "bg-danger-soft text-destructive")}>
                {picked === current.answer ? "Correct. " : "Not this one. "}
                {current.why}
              </p>
              <Button size="xl" className="w-full" onClick={() => (question + 1 < total ? setQuestion(question + 1) : finish())}>
                {question + 1 < total ? "Next question" : "Finish chapter"}
              </Button>
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function Loading() {
  return (
    <div className="mx-auto max-w-2xl space-y-3" aria-busy="true" aria-label="Loading the chapter">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

function Notice({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md pt-12 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children ? <p className="mt-2 text-muted-foreground">{children}</p> : null}
      <Link href="/read/novel" className={cn(buttonVariants({ size: "xl" }), "mt-5 w-full")}>
        All chapters
      </Link>
    </div>
  );
}
