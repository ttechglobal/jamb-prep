"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { PremiumChapter } from "@/components/novel/novel-ui";
import { Options } from "@/components/novel/options";
import { PracticeDeck } from "@/components/reading/deck";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MOCK_MINUTES, type NovelBankQuestion } from "@/lib/novel";
import { getNovelQuestions, markNovelSeen } from "@/lib/novel/client";
import { cn } from "@/lib/utils";

/** "/practice/book-5" or "/practice/2-10": a round from the book or a chapter. "/practice/mock": the timed mock. */
export default function NovelPracticePage() {
  const { set } = useParams<{ set: string }>();
  const [round, setRound] = useState(0);
  const match = /^(book|\d{1,2})(?:-(5|10))?$/.exec(set);
  if (set !== "mock" && !match) notFound();
  const from = !match ? "mock" : match[1] === "book" ? "book" : Number(match[1]);
  return <Round key={`${set}-${round}`} from={from} count={Number(match?.[2] ?? 10)} again={() => setRound((r) => r + 1)} />;
}

function Round({ from, count, again }: { from: number | "book" | "mock"; count: number; again: () => void }) {
  const [questions, setQuestions] = useState<NovelBankQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    // The whole-book round is drawn the way the mock is, spread over the chapters.
    getNovelQuestions(from === "book" ? "mock" : from)
      .then((q) => live && setQuestions(from === "mock" ? q : q.slice(0, count)))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [from, count]);

  const title = from === "mock" ? "Novel mock" : from === "book" ? "Novel practice" : `Chapter ${from} practice`;

  if (error?.includes("premium_required")) return <PremiumChapter title={title} />;
  if (error || questions?.length === 0) {
    return (
      <div className="mx-auto max-w-md pt-12 text-center">
        <h1 className="text-2xl font-semibold">{error ? "Couldn't load the questions" : "These questions are on the way"}</h1>
        {error ? <p className="mt-2 text-muted-foreground">Check your connection and try again.</p> : null}
        <Link href="/read/novel" className={cn(buttonVariants({ size: "xl" }), "mt-5 w-full")}>
          All chapters
        </Link>
      </div>
    );
  }
  if (!questions) {
    return (
      <div className="mx-auto max-w-2xl space-y-3" aria-busy="true" aria-label="Loading the questions">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (from === "mock") return <Questions title={title} questions={questions} again={again} />;
  return <SeenRound eyebrow={title} questions={questions} again={again} />;
}

function SeenRound({ eyebrow, questions, again }: { eyebrow: string; questions: NovelBankQuestion[]; again: () => void }) {
  useEffect(() => {
    markNovelSeen(questions.map((q) => q.id));
  }, [questions]);
  return <PracticeDeck closeHref="/read/novel" eyebrow={eyebrow} questions={questions} again={again} />;
}

/** The mock is timed and marks everything at the end. */
function Questions({ title, questions, again }: { title: string; questions: NovelBankQuestion[]; again: () => void }) {
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [done, setDone] = useState(false);
  const [seconds, setSeconds] = useState(MOCK_MINUTES * 60);

  const over = done || seconds <= 0;

  useEffect(() => {
    if (done) return;
    // Counted from a fixed end time, so a phone that sleeps does not gain minutes.
    const end = Date.now() + MOCK_MINUTES * 60_000;
    const timer = setInterval(() => setSeconds(Math.max(0, Math.round((end - Date.now()) / 1000))), 1000);
    return () => clearInterval(timer);
  }, [done]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [at, over]);

  useEffect(() => {
    markNovelSeen(questions.map((q) => q.id));
  }, [questions]);

  if (over) {
    const missed = questions.map((q, i) => ({ q, i })).filter(({ q, i }) => picks[i] !== q.answer);
    return (
      <div className="mx-auto max-w-md text-center">
        <h1 className="mt-6 text-3xl font-semibold">{title} done</h1>
        <p className="mt-1 font-display text-5xl font-semibold text-primary">
          {questions.length - missed.length} of {questions.length}
        </p>
        {missed.length > 0 ? (
          <details className="game-card mt-5 p-4 text-left">
            <summary className="min-h-6 cursor-pointer font-display font-semibold">See what I missed ({missed.length})</summary>
            <ul className="mt-3 flex flex-col gap-3">
              {missed.map(({ q }) => (
                <li key={q.id}>
                  <p className="font-semibold">{q.question}</p>
                  <p className="text-sm font-semibold text-primary">Answer: {q.options[q.answer]}</p>
                  <p className="text-sm text-muted-foreground">{q.why}</p>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        <div className="mt-5 flex flex-col gap-3">
          <Button variant="gold" size="xl" className="w-full" onClick={again}>
            Another mock
          </Button>
          <Link href="/read/novel" className={cn(buttonVariants({ variant: "outline", size: "xl" }), "w-full")}>
            All chapters
          </Link>
        </div>
      </div>
    );
  }

  const current = questions[at];
  const picked = picks[at];
  const last = at === questions.length - 1;
  const unanswered = questions.length - Object.keys(picks).length;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <Link href="/read/novel" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Chapters
        </Link>
        <h1 className="text-2xl leading-tight font-semibold">{title}</h1>
        <p className="mt-1 flex justify-between text-sm font-bold text-muted-foreground">
          <span>
            Question {at + 1} of {questions.length}
          </span>
          <span role="timer" className={cn("tabular-nums", seconds <= 60 && "text-destructive")}>
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </span>
        </p>
      </div>

      <h2 className="text-xl leading-snug font-semibold">{current.question}</h2>
      <Options question={current} picked={picked} reveal={false} onPick={(i) => setPicks((p) => ({ ...p, [at]: i }))} />

      <div className="flex gap-2">
        <Button variant="outline" size="xl" disabled={at === 0} onClick={() => setAt(at - 1)}>
          Back
        </Button>
        <Button size="xl" className="flex-1" onClick={() => (last ? setDone(true) : setAt(at + 1))}>
          {last ? "Finish mock" : "Next question"}
        </Button>
      </div>
      {last && unanswered > 0 ? <p className="text-center text-sm text-muted-foreground">{unanswered} not answered yet</p> : null}
    </div>
  );
}
