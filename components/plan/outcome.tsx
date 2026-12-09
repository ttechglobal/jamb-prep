"use client";

import Link from "next/link";
import { BookOpen, Loader2, RotateCcw, Star } from "lucide-react";
import { Confetti } from "@/components/game/game-ui";
import { StarPips } from "@/components/path/path-node";
import { Hero, Note, PlanLoading } from "@/components/plan/ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { usePlan, usePlanLessons } from "@/hooks/use-plan";
import { useStartSession } from "@/hooks/use-start-session";
import { isDone, practiseConfig, topicHref, topicTitle, weekDone } from "@/lib/plan/client";
import type { PlanReward } from "@/lib/types";

/** The result of a plan round: stars and what the next one needs, or a calm "try again". No red failure screen. */
export function PlanOutcome({ sessionId, reward, xp }: { sessionId: string; reward: PlanReward; xp: number }) {
  const { plan: data, failed } = usePlan();
  const { start, starting } = useStartSession();
  const week = data?.plan?.weeks.find((w) => w.week === reward.week);
  const topic = week?.topics.find((t) => t.key === reward.key);
  const { lessons, done } = usePlanLessons(topic);

  if (!data) return <PlanLoading failed={failed} />;

  const { correct, total, percent, starsAfter } = reward;
  const name = topic ? topicTitle(topic) : "this topic";
  const again = () => topic && start(practiseConfig(reward.week, topic));
  const review = `/session/${sessionId}/review`;

  if (starsAfter === 0) {
    const need = Math.ceil(total * 0.6);
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-3 px-4 pb-8 pt-8 text-center">
        <div className="flex flex-1 flex-col justify-center gap-4">
          <Hero icon={<RotateCcw />} className="border-[#C4B5FD] bg-violet-soft text-violet" />
          <h1 className="text-[2rem] font-semibold">Not there yet</h1>
          <p className="font-display text-5xl font-semibold text-violet">{percent}%</p>
          <p className="text-[0.95rem] text-muted-foreground">
            {correct} of {total} correct. You need {need} to pass this topic.
          </p>
          <div className="h-3 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-violet" style={{ width: `${Math.min(100, (correct / need) * 100)}%` }} />
          </div>
          <Note>Check the {total - correct} you missed{lessons?.length ? ", read the lesson again," : ""} then retry.</Note>
          <p className="text-sm font-semibold text-gold-ink">+{xp} XP</p>
        </div>
        <Link href={review} className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
          See what I missed
        </Link>
        {lessons?.length ? (
          <Link href={`/read/${lessons[0].id}`} className={buttonVariants({ variant: "outline", size: "xl", className: "w-full" })}>
            Read and Learn
          </Link>
        ) : null}
        <Button variant="outline" size="xl" className="w-full" disabled={starting || !topic} onClick={again}>
          {starting ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Try again
        </Button>
        <Link href="/plan" className="py-1 font-display font-semibold text-muted-foreground">
          Back to my plan
        </Link>
      </div>
    );
  }

  // The nearest star still to win, from this round's score.
  const target = starsAfter === 1 ? { at: 70, stars: 2 } : starsAfter === 2 ? { at: 80, stars: 3 } : null;
  const more = target ? Math.max(1, Math.ceil((total * target.at) / 100) - correct) : 0;
  const nextTopic = week?.topics.find((t) => t.key !== reward.key && !isDone(t));
  const finishedWeek = week && weekDone(week);
  // Passed the practice, but the topic is only finished once its lessons are read.
  const toRead = topic && !topic.read ? (lessons?.find((l) => !done.has(l.id)) ?? lessons?.[0]) : undefined;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-3 px-4 pb-8 pt-8 text-center">
      {starsAfter > reward.starsBefore ? <Confetti /> : null}
      <div className="flex flex-1 flex-col justify-center gap-4">
        <StarPips count={starsAfter} className="self-center [&_svg]:size-19" />
        <h1 className="text-[2.1rem] font-semibold">{percent < 60 ? "Keep practising" : percent >= 80 ? "Excellent!" : percent >= 70 ? "Good work!" : toRead ? "Practice passed" : "Topic finished!"}</h1>
        <p className="font-display text-[3.25rem] leading-none font-semibold text-primary">{percent}%</p>
        <p className="text-[0.95rem] text-muted-foreground">
          {correct} of {total} correct in {name}. {toRead ? "Finish the lesson to complete this topic." : percent < 60 ? "Your stars stay." : "This topic is finished."}
        </p>
        {target ? (
          <Note tone="gold">
            {more === 1 ? "One more correct answer" : `${more} more correct answers`} would have made it {target.at}% and {target.stars} stars.
          </Note>
        ) : null}
        <p className="text-sm font-semibold text-gold-ink">+{xp} XP</p>
      </div>
      {toRead ? (
        <Link href={`/read/${toRead.id}`} className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
          <BookOpen aria-hidden /> Finish reading
        </Link>
      ) : null}
      {starsAfter < 3 ? (
        <Button variant={toRead ? "outline" : "gold"} size="xl" className="w-full" disabled={starting || !topic} onClick={again}>
          {starting ? <Loader2 className="animate-spin" aria-hidden /> : <Star className="fill-current" aria-hidden />}
          Go for 3 stars
        </Button>
      ) : null}
      {finishedWeek ? (
        <Link href={`/plan/done?w=${week.week}`} className={buttonVariants({ size: "xl", className: "w-full" })}>
          See your week
        </Link>
      ) : nextTopic ? (
        <Link href={topicHref(reward.week, nextTopic)} className={buttonVariants({ size: "xl", className: "w-full" })}>
          <span className="truncate">Next topic: {topicTitle(nextTopic)}</span>
        </Link>
      ) : (
        <Link href="/plan" className={buttonVariants({ size: "xl", className: "w-full" })}>
          Back to my plan
        </Link>
      )}
      <Link href={review} className={buttonVariants({ variant: "outline", size: "xl", className: "w-full" })}>
        See my answers
      </Link>
    </div>
  );
}
