"use client";

import Link from "next/link";
import { Play } from "lucide-react";
import { MiniTopic, Note, PlanLoading, SectionLabel, StatTiles } from "@/components/plan/ui";
import { buttonVariants } from "@/components/ui/button";
import { usePlan } from "@/hooks/use-plan";
import { planTotals, subjectName } from "@/lib/plan/client";
import { subjectStyle } from "@/lib/game/subject-style";

/** Straight after building: the totals, what it covers, and the first week. */
export default function PlanReadyPage() {
  const { plan: data, failed } = usePlan();
  if (!data) return <PlanLoading failed={failed} />;
  if (!data.plan) {
    return (
      <Link href="/plan" className={buttonVariants({ size: "xl", className: "w-full" })}>
        Build my study plan
      </Link>
    );
  }

  const totals = planTotals(data.plan);
  const week = data.plan.weeks[data.currentWeek - 1];

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-3 pt-2">
      <h1 className="text-3xl leading-tight font-semibold">Your study plan is ready</h1>
      <StatTiles
        stats={[
          [data.plan.weeks.length, "weeks"],
          [totals.topics, "topics"],
          [totals.maxStars, "stars to win"],
        ]}
      />
      <section className="game-card p-3.5">
        <h2 className="text-lg font-semibold">What you will cover</h2>
        <p className="mt-1 mb-3 text-xs text-muted-foreground">Share of our past questions that come from your planned topics.</p>
        <ul className="flex flex-col gap-2.5">
          {data.plan.coverage.map((c) => (
            <li key={c.subjectId}>
              <p className="mb-1 flex justify-between text-[0.8rem] font-bold">
                <span>{subjectName(c.subjectId)}</span>
                <span>{c.percent}%</span>
              </p>
              <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full" style={{ width: `${c.percent}%`, background: subjectStyle(c.subjectId).color }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
      {data.missing.length > 0 ? (
        <Note tone="gold">We do not have plan topics for {data.missing.map(subjectName).join(" and ")} yet, so it is not in your plan.</Note>
      ) : null}
      <section className="game-card flex flex-col gap-2.5 p-3.5">
        <SectionLabel>Week {week.week}</SectionLabel>
        {week.topics.map((t) => (
          <MiniTopic key={t.key} topic={t} />
        ))}
      </section>
      <Link href="/plan" className={buttonVariants({ variant: "gold", size: "xl", className: "mt-2 w-full" })}>
        <Play className="fill-current" aria-hidden /> Start week {week.week}
      </Link>
    </div>
  );
}
