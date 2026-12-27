"use client";

import Link from "next/link";
import { Podium, useMockMonth } from "@/components/quiz/mock-board";
import { useMockDates } from "@/components/quiz/mock-home";
import { buttonVariants } from "@/components/ui/button";
import { dayName } from "@/lib/quiz/monthly";
import { cn } from "@/lib/utils";

/** The latest month's top performers, under the hero. */
export function LandingMock() {
  const dates = useMockDates();
  const month = dates?.months[0] ?? null;
  const { data } = useMockMonth(month);
  if (!dates) return null;

  const { current, next } = dates;
  const label = month ? new Date(`${month}-15T12:00:00+01:00`).toLocaleDateString("en-NG", { month: "long" }) : null;
  const open = current.state === "open";
  const late = current.state === "late";
  const takeable = open || late;

  return (
    <section aria-labelledby="mock-title" className="pt-10 lg:pt-16">
      <div className="grid overflow-hidden rounded-3xl bg-brand-deep text-white lg:grid-cols-2 lg:items-center lg:gap-6">
        <div className="p-5 text-center lg:p-8 lg:text-left">
          <h2 id="mock-title" className="text-3xl font-semibold leading-tight text-balance lg:text-4xl">
            {label ? `Top performers in our ${label} mock` : "Monthly JAMB mock"}
          </h2>
          <p className="mt-2 text-white/80">
            {open
              ? "The mock is on. Four subjects, 2 hours, scored out of 400."
              : late
                ? `Missed the ${current.title}? You can still take it. Four subjects, 2 hours, scored out of 400.`
              : next
                ? `Four subjects, 2 hours, scored out of 400. Next mock: ${dayName(next.opens)}.`
                : "Four subjects, 2 hours, scored out of 400."}
            {(takeable ? current : next)?.oneFree ? " Your first mock is free. After that, get Premium or invite 2 friends." : ""}
          </p>
          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:justify-center lg:justify-start">
            {takeable ? (
              <Link href={`/quiz/${current.code}`} className={buttonVariants({ variant: "gold", size: "xl", className: "w-full sm:w-auto" })}>
                Take the mock
              </Link>
            ) : null}
            <Link href={month ? `/mock/${month}` : "/mock"} className={buttonVariants({ variant: takeable ? "outline" : "gold", size: "xl", className: cn("w-full sm:w-auto", takeable && "text-foreground") })}>
              {month ? "See all" : "See the dates"}
            </Link>
          </div>
        </div>
        {month ? (
          <div className="self-end px-6 pt-2 lg:pt-8">
            <Podium rows={data?.rows ?? []} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
