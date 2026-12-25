"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PremiumText } from "@/components/literature/literature-ui";
import { PracticeDeck } from "@/components/reading/deck";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { findText, type LiteratureBankQuestion } from "@/lib/literature";
import { getLiteratureQuestions, markLiteratureSeen } from "@/lib/literature/client";
import { cn } from "@/lib/utils";

/** A round of 5 or 10: "/practice/1-5" is five questions on part 1, "/practice/all-10" ten on the whole text. */
export default function LiteraturePracticePage() {
  const { text, set } = useParams<{ text: string; set: string }>();
  const [round, setRound] = useState(0);
  const found = findText(text);
  const match = /^(all|\d{1,2})-(5|10)$/.exec(set);
  if (!found || !match) notFound();
  const part = match[1] === "all" ? null : Number(match[1]);
  return <Round key={`${set}-${round}`} text={text} title={found.title} part={part} count={Number(match[2])} again={() => setRound((r) => r + 1)} />;
}

type RoundProps = { text: string; title: string; part: number | null; count: number; again: () => void };

function Round({ text, title, part, count, again }: RoundProps) {
  const [questions, setQuestions] = useState<LiteratureBankQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const back = `/read/literature/${text}`;
  const name = part === null ? "Whole text" : findText(text)?.kind === "drama" && part > 0 ? `Act ${part}` : "This part";

  useEffect(() => {
    let live = true;
    getLiteratureQuestions(text, part, count)
      .then((q) => live && setQuestions(q))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [text, part, count]);

  if (error?.includes("premium_required")) return <PremiumText title={`${name} practice`} back={back} />;
  if (error || questions?.length === 0) {
    return (
      <div className="mx-auto max-w-md pt-12 text-center">
        <h1 className="text-2xl font-semibold">{error ? "Couldn't load the questions" : "These questions are on the way"}</h1>
        {error ? <p className="mt-2 text-muted-foreground">Check your connection and try again.</p> : null}
        <Link href={back} className={cn(buttonVariants({ size: "xl" }), "mt-5 w-full")}>
          All parts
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
  return <SeenRound back={back} eyebrow={`${title} · ${name}`} questions={questions} again={again} />;
}

function SeenRound({ back, eyebrow, questions, again }: { back: string; eyebrow: string; questions: LiteratureBankQuestion[]; again: () => void }) {
  useEffect(() => {
    markLiteratureSeen(questions.map((q) => q.id));
  }, [questions]);
  return <PracticeDeck closeHref={back} eyebrow={eyebrow} questions={questions} again={again} />;
}

