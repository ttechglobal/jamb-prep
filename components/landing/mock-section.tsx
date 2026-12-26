"use client";

import Link from "next/link";
import { MockBoard, useMockBoard } from "@/components/quiz/mock-board";
import { buttonVariants } from "@/components/ui/button";

/** The monthly mock and its top three, under the hero. Shows nothing outside the mock season. */
export function LandingMock() {
  const { mock, rows } = useMockBoard();
  if (!mock) return null;
  const top = rows?.slice(0, 3) ?? [];

  return (
    <section aria-labelledby="mock-title" className="pt-10 lg:pt-16">
      <div className="game-card grid gap-5 p-5 lg:grid-cols-2 lg:items-center lg:gap-10 lg:p-8">
        <div>
          <h2 id="mock-title" className="text-3xl font-semibold leading-tight lg:text-4xl">
            {mock.title}
          </h2>
          <p className="mt-2 text-muted-foreground">
            {mock.state === "open"
              ? "Open to everyone this weekend. Four subjects, 2 hours, scored out of 400. No account needed."
              : mock.state === "soon"
                ? "Four subjects, 2 hours, scored out of 400."
                : "It has closed. Here are this month's top scorers."}
          </p>
          <Link href="/mock" className={buttonVariants({ size: "xl", className: "mt-4 w-full sm:w-auto" })}>
            {mock.state === "open" ? "Take the mock" : mock.state === "soon" ? "See the dates" : "See all top scorers"}
          </Link>
        </div>
        {mock.state !== "soon" ? (
          <div>
            <h3 className="font-display text-lg font-semibold">{mock.state === "open" ? "Top scorers so far" : "Top scorers"}</h3>
            {top.length ? <MockBoard rows={top} /> : <p className="mt-1 text-sm text-muted-foreground">{rows ? "No scores yet. Be the first." : "Loading"}</p>}
          </div>
        ) : null}
      </div>
    </section>
  );
}
