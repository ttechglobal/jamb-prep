"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { thisWeek, weekCode, weekTopics } from "@/lib/quiz/week";
import { cn } from "@/lib/utils";

/** This week's community quiz, one tap away, so nobody has to ask for a code. */
export function ThisWeekQuiz() {
  // Today's date is only known in the browser, so the card appears after the page loads.
  const [week, setWeek] = useState<ReturnType<typeof thisWeek>>(null);

  useEffect(() => {
    const timer = setTimeout(() => setWeek(thisWeek()), 0);
    return () => clearTimeout(timer);
  }, []);

  if (!week) return null;

  return (
    <div>
      <p className="text-sm font-semibold text-primary">
        Week {week.week}: {week.dates}
      </p>
      <ul className="mt-2 space-y-1 text-sm">
        {weekTopics(week.week).map((t) => (
          <li key={t.id}>
            <span className="font-semibold">{t.name}:</span> {t.topic}
          </li>
        ))}
      </ul>
      <Link href={`/quiz/${weekCode(week.week)}`} className={cn(buttonVariants({ size: "xl" }), "mt-4 w-full")}>
        Take this week&apos;s quiz
      </Link>
    </div>
  );
}
