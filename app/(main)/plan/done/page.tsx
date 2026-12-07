"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Crown } from "lucide-react";
import { Suspense } from "react";
import { Confetti } from "@/components/game/game-ui";
import { StarPips } from "@/components/path/path-node";
import { Hero, MiniTopic, PlanLoading, SectionLabel } from "@/components/plan/ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { usePlan } from "@/hooks/use-plan";
import { topicTitle, weekDone, weekPerfect } from "@/lib/plan/client";

export default function WeekDonePage() {
  return (
    <Suspense>
      <WeekDone />
    </Suspense>
  );
}

/** The celebration for a finished week, with a crown when every topic has three stars. */
function WeekDone() {
  const asked = Number(useSearchParams().get("w"));
  const { plan: data, failed } = usePlan();
  if (!data) return <PlanLoading failed={failed} />;
  const week = data.plan?.weeks.find((w) => w.week === asked);
  if (!week || !weekDone(week)) {
    return (
      <Link href="/plan" className={buttonVariants({ size: "xl", className: "w-full" })}>
        Back to my plan
      </Link>
    );
  }
  const perfect = weekPerfect(week);
  const next = data.plan!.weeks.find((w) => w.week === week.week + 1);

  async function share() {
    const text = `${perfect ? "Perfect week" : "Week done"}! I finished week ${week!.week} of 14 on my JAMB Prep study plan: ${week!.topics.map(topicTitle).join(" and ")}.`;
    if (navigator.share) await navigator.share({ text }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 pt-4 text-center">
      <Confetti />
      <Hero icon={perfect ? <Crown className="fill-white" /> : <Check strokeWidth={3} />} className="border-gold-edge bg-gold text-gold-ink" />
      <h1 className="text-[2.1rem] leading-tight font-semibold">{perfect ? "Perfect week!" : "Week done!"}</h1>
      <p className="text-[0.95rem] text-muted-foreground">
        {perfect
          ? `Every topic at 3 stars. Week ${week.week} gets a crown on your road.`
          : `You finished week ${week.week}. Get 3 stars on every topic for a crown.`}
      </p>
      <section className="game-card flex flex-col gap-3 p-3.5 text-left">
        {week.topics.map((t) => (
          <MiniTopic key={t.key} topic={t} right={<StarPips count={t.stars} className="[&_svg]:size-4" />} />
        ))}
      </section>
      {next && next.topics.length > 0 ? (
        <section className="game-card p-3.5 text-left">
          <SectionLabel>Next week</SectionLabel>
          <p className="mt-1.5 text-sm text-muted-foreground">{next.topics.map(topicTitle).join(", and ")}</p>
        </section>
      ) : null}
      <Button size="xl" className="mt-3 w-full" onClick={share}>
        Share with my group
      </Button>
      <Link href="/plan/road" className={buttonVariants({ variant: "outline", size: "xl", className: "w-full" })}>
        See my road
      </Link>
    </div>
  );
}
