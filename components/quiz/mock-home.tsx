"use client";

import Link from "next/link";
import { Loader2, Play } from "lucide-react";
import { ShareQuiz } from "@/components/quiz/invite";
import { MockBoard, useMockBoard } from "@/components/quiz/mock-board";
import { buttonVariants } from "@/components/ui/button";

const day = (date: string) => new Date(`${date}T12:00:00+01:00`).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });

/** The current mock and its ranking. `base` keeps a student inside the app when they came from it. */
export function MockHome({ base }: { base: "/quiz" | "/community" }) {
  const { mock, rows, failed } = useMockBoard();

  if (!mock) return <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" aria-label="Loading" />;

  const when = {
    soon: `Opens ${day(mock.opens)}, 6am`,
    open: `Open now until ${day(mock.closes)}, 10pm`,
    over: "This mock has closed",
  }[mock.state];

  // "December 2026"
  const month = new Date(`${mock.opens}T12:00:00+01:00`).toLocaleDateString("en-NG", { month: "long", year: "numeric" });

  return (
    <div className="space-y-3">
      <header className="rounded-3xl bg-brand-deep p-5 text-white">
        <p className="font-display text-sm font-semibold text-white/75">JAMB Prep monthly mock</p>
        <h1 className="mt-0.5 text-2xl font-semibold text-balance">Top scorers: {month} mock</h1>
        <p className="mt-1 text-sm text-white/85">
          Use of English and three subjects, 2 hours, scored out of 400. {when}.
        </p>
        <Link href={`${base}/${mock.code}`} className={buttonVariants({ variant: "gold", size: "xl", className: "mt-4 w-full" })}>
          {mock.state === "over" ? (
            "See my score and answers"
          ) : (
            <>
              <Play className="fill-current" aria-hidden /> {mock.state === "open" ? "Take the mock" : "See the mock"}
            </>
          )}
        </Link>
      </header>

      {mock.state !== "soon" ? (
        <section aria-labelledby="board-title" className="game-card p-4">
          <h2 id="board-title" className="text-lg font-semibold">
            {mock.state === "open" ? "Top scorers so far" : "Top scorers"}
          </h2>
          {rows?.length ? <MockBoard rows={rows} /> : null}
          {rows && !rows.length ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {mock.state === "open" ? "No scores yet. Be the first on the board." : "No scores."}
            </p>
          ) : null}
          {!rows ? <p className="mt-1 text-sm text-muted-foreground">{failed ? "Couldn't load the ranking. Refresh to try again." : "Loading"}</p> : null}
        </section>
      ) : null}

      {mock.state === "over" ? null : (
        <ShareQuiz message={`${mock.title} on JAMB Prep: ${when.charAt(0).toLowerCase()}${when.slice(1)}. Take it and compare scores:`} link={`${window.location.origin}/mock`} />
      )}
    </div>
  );
}
