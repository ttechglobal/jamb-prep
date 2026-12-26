"use client";

import Link from "next/link";
import { MockBoard, useMockMonth } from "@/components/quiz/mock-board";
import { useMockDates } from "@/components/quiz/mock-home";
import { buttonVariants } from "@/components/ui/button";
import { dayName } from "@/lib/quiz/monthly";

/** The latest month's top performers, under the hero. */
export function LandingMock() {
  const dates = useMockDates();
  const month = dates?.months[0] ?? null;
  const { data } = useMockMonth(month);
  if (!dates) return null;

  const { current, next } = dates;
  const label = month ? new Date(`${month}-15T12:00:00+01:00`).toLocaleDateString("en-NG", { month: "long" }) : null;
  const open = current.state === "open";

  return (
    <section aria-labelledby="mock-title" className="pt-10 lg:pt-16">
      <div className="game-card grid gap-5 p-5 lg:grid-cols-2 lg:items-center lg:gap-10 lg:p-8">
        <div>
          <h2 id="mock-title" className="text-3xl font-semibold leading-tight lg:text-4xl">
            {label ? `Top performers in our ${label} mock` : "Monthly JAMB mock"}
          </h2>
          <p className="mt-2 text-muted-foreground">
            {open
              ? "The mock is on. Four subjects, 2 hours, scored out of 400."
              : next
                ? `Four subjects, 2 hours, scored out of 400. Next mock: ${dayName(next.opens)}.`
                : "Four subjects, 2 hours, scored out of 400."}
          </p>
          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            {open ? (
              <Link href={`/quiz/${current.code}`} className={buttonVariants({ size: "xl", className: "w-full sm:w-auto" })}>
                Take the mock
              </Link>
            ) : null}
            <Link href={month ? `/mock/${month}` : "/mock"} className={buttonVariants({ variant: open ? "outline" : "default", size: "xl", className: "w-full sm:w-auto" })}>
              {month ? "See all" : "See the dates"}
            </Link>
          </div>
        </div>
        {month ? (
          <div>
            {data?.rows.length ? <MockBoard rows={data.rows.slice(0, 3)} /> : <p className="text-sm text-muted-foreground">{data ? "No scores yet. Be the first." : "Loading"}</p>}
          </div>
        ) : null}
      </div>
    </section>
  );
}
