"use client";

import Link from "next/link";
import { Check, Crown, Play, Star, Trophy } from "lucide-react";
import { Meter } from "@/components/game/game-ui";
import { PlanLoading, PlanToggle } from "@/components/plan/ui";
import { buttonVariants } from "@/components/ui/button";
import { usePlan } from "@/hooks/use-plan";
import { planTotals, topicTitle, weekDone, weekPerfect, type PlanWeek } from "@/lib/plan/client";
import { cn } from "@/lib/utils";

const NODE = {
  crown: "bg-gold border-gold-edge text-gold-ink",
  done: "bg-brand-bright border-primary-edge text-white",
  now: "bg-violet border-[#4C1D95] text-white shadow-[0_0_0_6px_#DDD6FE]",
  mock: "bg-violet-soft border-[#C4B5FD] text-[#4C1D95]",
  open: "bg-muted border-[#CBD5CE] text-muted-foreground",
};

/** The 14 weeks as a trail, with the star total. */
export default function RoadPage() {
  const { plan: data, failed } = usePlan();
  if (!data) return <PlanLoading failed={failed} />;
  if (!data.plan) {
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-3">
        <PlanToggle active="road" />
        <Link href="/plan" className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
          Build my study plan
        </Link>
      </div>
    );
  }
  const totals = planTotals(data.plan);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-2.5">
      <PlanToggle active="road" />
      <section className="game-card flex items-center gap-3 px-3 py-2.5">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold-edge">
          <Star className="size-5" strokeWidth={2.4} />
        </span>
        <div className="flex-1">
          <p className="mb-1.5 flex justify-between gap-2 font-display font-semibold">
            <span>Road to UTME</span>
            <span className="text-gold-ink">
              {totals.stars} of {totals.maxStars}
            </span>
          </p>
          <Meter percent={totals.maxStars ? (totals.stars / totals.maxStars) * 100 : 0} label="Stars won" />
        </div>
      </section>

      <ol className="relative flex flex-col gap-3.5 py-3">
        <span aria-hidden className="absolute inset-y-8 left-1/2 border-l-4 border-dotted border-[#CBD5CE]" />
        {data.plan.weeks.map((week, i) => (
          <Node key={week.week} week={week} current={data.currentWeek} right={i % 2 === 1} />
        ))}
      </ol>
    </div>
  );
}

function Node({ week, current, right }: { week: PlanWeek; current: number; right: boolean }) {
  const state = weekPerfect(week) ? "crown" : weekDone(week) ? "done" : week.week === current ? "now" : week.mock ? "mock" : "open";
  const about =
    state === "now" ? "You are here" : state === "mock" ? week.mock! : week.week === 14 && week.topics.length === 0 ? "Final revision" : week.topics.map(topicTitle).join(", ");

  return (
    <li className="relative">
      <Link
        href={week.week === current ? "/plan" : `/plan?w=${week.week}`}
        aria-label={`Week ${week.week}. ${about}. ${state === "crown" ? "Perfect week." : state === "done" ? "Done." : week.open ? "" : "Premium."}`}
        className={cn("flex items-center justify-center gap-3", right ? "-translate-x-5" : "translate-x-5")}
      >
        <span className={cn("w-32 text-xs leading-snug text-muted-foreground", right ? "text-right" : "invisible")}>
          <span className="block font-display text-sm font-semibold text-foreground">Week {week.week}</span>
          {right ? <span className="line-clamp-2">{about}</span> : null}
        </span>
        <span className={cn("grid size-14.5 shrink-0 place-items-center rounded-full border-b-[6px] font-display text-xl font-semibold", NODE[state])}>
          {state === "crown" ? (
            <Crown className="size-6.5 fill-white" aria-hidden />
          ) : state === "done" ? (
            <Check className="size-6.5" strokeWidth={3.5} aria-hidden />
          ) : state === "now" ? (
            <Play className="size-5.5 fill-current" aria-hidden />
          ) : state === "mock" ? (
            <Trophy className="size-6" aria-hidden />
          ) : (
            week.week
          )}
        </span>
        <span className={cn("w-32 text-xs leading-snug text-muted-foreground", right && "invisible")}>
          <span className="block font-display text-sm font-semibold text-foreground">Week {week.week}</span>
          {right ? null : <span className="line-clamp-2">{about}</span>}
        </span>
      </Link>
    </li>
  );
}
