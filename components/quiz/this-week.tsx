"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { buttonVariants } from "@/components/ui/button";
import { mockInWeek } from "@/lib/quiz/monthly";
import { activeQuiz, thisWeek } from "@/lib/quiz/week";
import { cn } from "@/lib/utils";

/** This week's community quiz, one tap away, so nobody has to ask for a code. */
export function ThisWeekQuiz({ base = "/quiz" }: { base?: "/quiz" | "/community" }) {
  // Today's date is only known in the browser, so the card appears after the page loads.
  const [quiz, setQuiz] = useState<ReturnType<typeof activeQuiz>>(null);

  const [mock, setMock] = useState<ReturnType<typeof mockInWeek>>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuiz(activeQuiz());
      const week = thisWeek();
      setMock(week ? mockInWeek(week.from) : null);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  if (mock) {
    return (
      <section aria-label="This week's mock" className="game-card p-4">
        <p className="font-display text-lg font-semibold">{mock.title} this weekend</p>
        <p className="mt-1 text-sm text-muted-foreground">The mock takes the place of the community quiz.</p>
        <Link href={`${base}/${mock.code}`} className={cn(buttonVariants({ size: "xl" }), "mt-4 w-full")}>
          Open the mock
        </Link>
      </section>
    );
  }

  if (!quiz) return null;

  return (
    <section aria-label="This week's quiz" className="game-card p-4">
      <p className="font-display text-lg font-semibold">{quiz.heading}</p>
      <ul className="mt-3 space-y-2.5">
        {quiz.topics.map((t) => (
          <li key={t.id} className="flex items-center gap-3">
            <SubjectIcon id={t.id} className="size-9" />
            <span className="min-w-0 text-sm leading-tight">
              <span className="block font-semibold">{t.name}</span>
              <span className="block text-muted-foreground">{t.topic}</span>
            </span>
          </li>
        ))}
      </ul>
      <Link href={`${base}/${quiz.code}`} className={cn(buttonVariants({ size: "xl" }), "mt-4 w-full")}>
        Open this week&apos;s quiz
      </Link>
    </section>
  );
}
