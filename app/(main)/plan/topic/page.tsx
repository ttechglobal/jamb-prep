"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Clock, Loader2, Play } from "lucide-react";
import { Suspense } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { PlanLoading, StarLadder, SubjectLabel } from "@/components/plan/ui";
import { PremiumCard } from "@/components/premium/premium-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { usePlan, usePlanLessons } from "@/hooks/use-plan";
import { useStartSession } from "@/hooks/use-start-session";
import { isDone, practiseConfig, topicTitle } from "@/lib/plan/client";
import { cn } from "@/lib/utils";

export default function PlanTopicPage() {
  return (
    <Suspense>
      <Topic />
    </Suspense>
  );
}

/** One topic of a week: read, practise 20, win stars. */
function Topic() {
  const params = useSearchParams();
  const { plan: data, failed } = usePlan();
  const { start, starting } = useStartSession();
  const week = data?.plan?.weeks.find((w) => w.week === Number(params.get("w")));
  const topic = week?.topics.find((t) => t.key === params.get("k"));
  const { lessons, done } = usePlanLessons(topic);

  if (!data) return <PlanLoading failed={failed} />;
  if (!week || !topic) {
    return (
      <div className="mx-auto max-w-md pt-10 text-center">
        <p className="text-muted-foreground">That topic is not on your plan.</p>
        <Link href="/plan" className={buttonVariants({ size: "xl", className: "mt-4 w-full" })}>
          Back to my plan
        </Link>
      </div>
    );
  }

  const read = lessons?.filter((l) => done.has(l.id)).length ?? 0;
  const lesson = lessons?.find((l) => !done.has(l.id)) ?? lessons?.[0];
  const soon = lessons !== null && lessons.length === 0;
  const running = topic.sessionId !== null;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-3">
      <Link href={`/plan?w=${week.week}`} className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-bold text-muted-foreground">
        <ArrowLeft className="size-4.5" aria-hidden /> Week {week.week}
      </Link>
      <div className="flex items-center gap-3">
        <SubjectIcon id={topic.subjectId} className="size-13 rounded-2xl" iconClassName="size-6.5" />
        <div className="min-w-0">
          <SubjectLabel id={topic.subjectId} />
          <h1 className="text-[1.45rem] leading-tight font-semibold">{topicTitle(topic)}</h1>
        </div>
      </div>

      {!week.open ? (
        <PremiumCard title="This week is on Premium">Premium opens every week of your study plan, community quizzes and thousands of questions.</PremiumCard>
      ) : (
        <>
          {soon ? (
            <>
              <section className="game-card flex items-center gap-3 p-3.5">
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-soft text-sky">
                  <Clock className="size-5" />
                </span>
                <div>
                  <h2 className="text-[1.05rem] leading-tight font-semibold">Read and Learn is on the way</h2>
                  <p className="text-[0.8rem] text-muted-foreground">We are still writing this lesson.</p>
                </div>
              </section>
              <p className="text-[0.95rem] text-muted-foreground">You can practise now. Your stars count the same.</p>
            </>
          ) : (
            <ol className="game-card flex flex-col gap-5 px-4 py-4.5">
              <Step
                n={1}
                title="Read and Learn"
                sub={lessons === null ? "Finding the notes…" : read === lessons.length ? "Done" : read > 0 ? `${read} of ${lessons.length} read` : "Short notes on this topic"}
                state={lessons !== null && read === lessons.length ? "done" : "now"}
              />
              <Step
                n={2}
                title="Practise 20 questions"
                sub={
                  running
                    ? `${topic.answered ?? 0} answered, ${(topic.total ?? 20) - (topic.answered ?? 0)} to go`
                    : topic.best !== null
                      ? `Best so far: ${topic.best}%`
                      : "Not started"
                }
                state={isDone(topic) ? "done" : running ? "now" : "todo"}
              />
              <Step
                n={3}
                title="Win your stars"
                sub={isDone(topic) ? `${topic.stars} of 3 won` : "60% finishes the topic"}
                state={isDone(topic) ? "done" : "todo"}
              />
            </ol>
          )}
          <StarLadder />
          <div className="mt-2 flex flex-col gap-2.5">
            <Button variant="gold" size="xl" className="w-full" disabled={starting} onClick={() => start(practiseConfig(week.week, topic))}>
              {starting ? <Loader2 className="animate-spin" aria-hidden /> : <Play className="fill-current" aria-hidden />}
              {running ? "Continue practising" : topic.best !== null ? "Practise again" : "Practise 20 questions"}
            </Button>
            {lesson ? (
              <Link href={`/read/${lesson.id}`} className={buttonVariants({ variant: "outline", size: "xl", className: "w-full" })}>
                {read > 0 ? "Read and Learn again" : "Read and Learn"}
              </Link>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

function Step({ n, title, sub, state }: { n: number; title: string; sub: string; state: "done" | "now" | "todo" }) {
  return (
    <li className="flex items-center gap-3">
      <span
        aria-hidden
        className={cn(
          "grid size-8.5 shrink-0 place-items-center rounded-full font-display text-[0.95rem] font-semibold",
          state === "done" ? "bg-primary text-primary-foreground" : state === "now" ? "bg-violet text-white shadow-[0_0_0_5px_#DDD6FE]" : "bg-muted text-muted-foreground",
        )}
      >
        {state === "done" ? <Check className="size-4.5" strokeWidth={3.5} /> : n}
      </span>
      <span>
        <span className="block font-display text-[1.05rem] leading-tight font-semibold">{title}</span>
        <span className="block text-[0.8rem] text-muted-foreground">{sub}</span>
      </span>
    </li>
  );
}
