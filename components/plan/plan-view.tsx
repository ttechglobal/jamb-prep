"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeftRight, BookOpen, ChevronRight, Loader2, Lock, Play, RotateCcw, Trophy, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SubjectIcon } from "@/components/game/game-ui";
import { FreeNotice } from "@/components/premium/free-notice";
import { PremiumCard, PremiumLine } from "@/components/premium/premium-card";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Hero,
  LinkRow,
  LockedTopics,
  MiniTopic,
  Note,
  PlanLoading,
  PlanToggle,
  SectionLabel,
  StatTiles,
  TopicCard,
  WeekHead,
} from "@/components/plan/ui";
import { usePlan } from "@/hooks/use-plan";
import { useAppState } from "@/lib/app-state";
import {
  buildPlan,
  isDone,
  planTotals,
  subjectName,
  topicHref,
  topicTitle,
  weekDone,
  type PlanData,
  type PlanTopic,
  type PlanWeek,
  type StudyPlan,
} from "@/lib/plan/client";
import { mockInWeek } from "@/lib/quiz/monthly";
import { weekCode } from "@/lib/quiz/week";

const DAY = 86_400_000;
const longDate = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", timeZone: "Africa/Lagos" });

/** Home: this week of the study plan, in whichever case the student is in. */
export function PlanView() {
  const { plan: data, failed, reload } = usePlan();
  const params = useSearchParams();
  const [keepOld, setKeepOld] = useState(false);

  if (!data) return <PlanLoading failed={failed} />;
  if (!data.plan) return data.over ? <ExamTime /> : <NoPlan data={data} />;
  if (data.plan.changed && !keepOld && !data.over) return <SubjectsChanged data={data} plan={data.plan} onKeep={() => setKeepOld(true)} onDone={reload} />;
  if (data.over) return <ExamTime plan={data.plan} />;

  const asked = Number(params.get("w"));
  const viewing = data.plan.weeks.find((w) => w.week === asked) ?? data.plan.weeks[data.currentWeek - 1];
  return <Week data={data} plan={data.plan} week={viewing} />;
}

/** Nothing built yet. Also where a quiz link sends a student who has no plan (`?next=`). */
function NoPlan({ data }: { data: PlanData }) {
  const { profile } = useAppState();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [building, setBuilding] = useState(false);
  const nothing = data.missing.length === data.subjectIds.length;

  async function build() {
    setBuilding(true);
    try {
      await buildPlan();
      router.push(next?.startsWith("/quiz/") || next?.startsWith("/community/") ? next : "/plan/ready");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't build your plan. Try again.");
      setBuilding(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-3">
      <FreeNotice />
      <header className="rounded-3xl border-b-[6px] border-[#4C1D95] bg-violet p-5 text-white">
        <p className="font-display text-xs font-semibold tracking-wide uppercase">{data.daysToExam} days to UTME</p>
        <h1 className="mt-1.5 mb-2 text-3xl leading-tight font-semibold">Wondering what to study?</h1>
        <p className="text-sm leading-snug">Build your study plan: two topics to learn and practise each week until UTME, picked for your subjects.</p>
      </header>

      <SectionLabel>Your subjects</SectionLabel>
      <ul className="grid grid-cols-2 gap-2">
        {(profile?.subjectIds ?? []).map((id) => (
          <li key={id} className="game-card flex items-center gap-2.5 p-2.5">
            <SubjectIcon id={id} className="size-8.5 rounded-lg" iconClassName="size-4" />
            <span className="min-w-0 truncate text-sm font-bold">{subjectName(id)}</span>
          </li>
        ))}
      </ul>
      {data.missing.length > 0 ? (
        <Note tone="gold">
          {nothing
            ? "We do not have plan topics for your subjects yet. All topics and Practice still work."
            : `We do not have plan topics for ${data.missing.map(subjectName).join(" and ")} yet. Your plan covers the others.`}
        </Note>
      ) : null}
      <Link href="/settings" className="self-center p-2.5 text-sm font-bold text-primary underline">
        Change subjects
      </Link>
      {nothing ? (
        <Link href="/path" className={buttonVariants({ variant: "outline", size: "xl", className: "w-full" })}>
          See all topics
        </Link>
      ) : (
        <Button variant="gold" size="xl" className="w-full" disabled={building} onClick={build}>
          {building ? <Loader2 className="animate-spin" aria-hidden /> : <Play className="fill-current" aria-hidden />}
          Build my study plan
        </Button>
      )}
    </div>
  );
}

/** The profile's subjects no longer match the plan: say what will change before rebuilding. */
function SubjectsChanged({ data, plan, onKeep, onDone }: { data: PlanData; plan: StudyPlan; onKeep: () => void; onDone: () => Promise<unknown> }) {
  const [building, setBuilding] = useState(false);
  const leaving = plan.subjectIds.filter((s) => !data.subjectIds.includes(s));
  const joining = data.subjectIds.filter((s) => !plan.subjectIds.includes(s));
  const staying = data.subjectIds.filter((s) => plan.subjectIds.includes(s));
  const list = (ids: string[]) => ids.map(subjectName).join(" and ");

  async function rebuild() {
    setBuilding(true);
    try {
      await buildPlan();
      await onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't rebuild your plan. Try again.");
      setBuilding(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-3">
      <h1 className="text-3xl leading-tight font-semibold">Your subjects changed</h1>
      <section className="game-card flex flex-col gap-3 p-3.5">
        {leaving.map((id) => (
          <p key={id} className="flex items-center gap-2.5">
            <SubjectIcon id={id} className="size-8.5 rounded-lg" iconClassName="size-4" />
            <span className="flex-1 text-sm font-bold">{subjectName(id)} leaves your plan</span>
            <ArrowLeftRight className="size-5 text-muted-foreground" aria-hidden />
          </p>
        ))}
        {joining.map((id) => (
          <p key={id} className="flex items-center gap-2.5">
            <SubjectIcon id={id} className="size-8.5 rounded-lg" iconClassName="size-4" />
            <span className="flex-1 text-sm font-bold">{subjectName(id)} joins it</span>
          </p>
        ))}
      </section>
      <Note tone="green">
        {staying.length ? `Your ${list(staying)} stars stay. ` : ""}
        {leaving.length ? `${list(leaving)} stars are kept in case you switch back.` : ""}
      </Note>
      <p className="text-sm text-muted-foreground">The rest of your weeks are rebuilt. Weeks you have finished do not change.</p>
      <Button size="xl" className="mt-2 w-full" disabled={building} onClick={rebuild}>
        {building ? <Loader2 className="animate-spin" aria-hidden /> : null}
        Rebuild my study plan
      </Button>
      <Button variant="outline" size="xl" className="w-full" disabled={building} onClick={onKeep}>
        Keep the old plan for now
      </Button>
    </div>
  );
}

function Week({ data, plan, week }: { data: PlanData; plan: StudyPlan; week: PlanWeek }) {
  const current = data.currentWeek;
  const isCurrent = week.week === current;
  const done = week.topics.filter(isDone).length;
  const total = week.topics.length;
  const expired = !data.premium && data.premiumUntil !== null;
  const final = week.week === 14;
  const head = { week: week.week, days: data.daysToExam, done, total };

  const body = !week.open ? (
    <>
      {expired ? <Note tone="gold">Your Premium ended on {longDate.format(new Date(data.premiumUntil!))}. Your stars and progress are safe.</Note> : null}
      <WeekHead {...head} tone="grey" />
      <LockedTopics topics={week.topics} label={isCurrent ? "This week on your plan" : `Week ${week.week} on your plan`} />
      {expired ? (
        <PremiumCard title="Finish what you started">
          {14 - current + 1} {14 - current === 0 ? "week" : "weeks"} left before your exam.
        </PremiumCard>
      ) : (
        <PremiumCard title="Keep your streak going">
          {plan.weeks.filter((w) => w.week >= plan.firstWeek && w.week <= plan.firstWeek + 1).every(weekDone)
            ? `You finished your two free weeks. `
            : `Your two free weeks are weeks ${plan.firstWeek} and ${plan.firstWeek + 1}. `}
          Premium opens the other weeks, community quizzes and thousands of questions.
        </PremiumCard>
      )}
      {isCurrent && !expired && week.week < 14 && !mockInWeek(week.from) ? (
        <LinkRow href={`/community/${weekCode(week.week)}`} icon={<Lock />} tint="bg-violet-soft text-violet" title="Community quiz" sub="Premium" />
      ) : null}
    </>
  ) : (
    <>
      {isCurrent && plan.firstWeek === current && current > 1 && !final ? (
        <Note>Welcome! Everyone is on week {current}, so you start there. No backlog.</Note>
      ) : null}
      <WeekHead {...head} tone={final ? "violet" : "green"} />
      {final ? <SectionLabel>Your three weakest topics</SectionLabel> : null}
      {week.topics.map((t) => (
        <TopicCard key={t.key} week={week.week} topic={t} status={final && !t.sessionId && t.best !== null ? `Best so far: ${t.best}%` : undefined} />
      ))}
      {isCurrent && weekDone(week) && !final ? (
        <Link href={`/plan/done?w=${week.week}`} className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}>
          <Trophy aria-hidden /> Week done. See it
        </Link>
      ) : null}
      {isCurrent ? <CatchUp plan={plan} current={current} /> : null}
      {!data.premium && !final ? (
        <PremiumLine>
          Weeks {plan.firstWeek} and {plan.firstWeek + 1} are free. Premium opens all 14.
        </PremiumLine>
      ) : null}
      {isCurrent && plan.firstWeek === current && current > 1 && !final ? (
        <LinkRow
          href="/plan/road"
          icon={<RotateCcw />}
          tint="bg-gold-soft text-gold-ink"
          title={current === 2 ? "Week 1" : `Weeks 1 to ${current - 1}`}
          sub="Optional, when you have time"
        />
      ) : null}
      <Extras week={week} isCurrent={isCurrent} />
    </>
  );

  const next = week.open ? week.topics.find((t) => !isDone(t)) : undefined;
  const totals = planTotals(plan);

  return (
    <div className="mx-auto max-w-xl lg:grid lg:max-w-4xl lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-7">
      <div className="flex flex-col gap-2.5">
        <PlanToggle active="week" />
        <FreeNotice />
        {!isCurrent ? (
          <Link href="/plan" className="inline-flex min-h-9 items-center gap-1 text-sm font-bold text-muted-foreground">
            Back to this week (week {current}) <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : null}
        {body}
      </div>
      <aside className="hidden flex-col gap-3.5 pt-14 lg:flex">
        {next ? (
          <section className="game-card border-violet/40 bg-violet-soft/40 p-4">
            <p className="font-display text-xs font-semibold tracking-wide text-violet">NEXT UP</p>
            <p className="mt-1 mb-3 font-display text-xl leading-tight font-semibold">{topicTitle(next)}</p>
            <Link href={topicHref(week.week, next)} className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
              <Play className="fill-current" aria-hidden /> Continue
            </Link>
          </section>
        ) : null}
        <RoadSummary totals={totals} />
      </aside>
    </div>
  );
}

function RoadSummary({ totals }: { totals: ReturnType<typeof planTotals> }) {
  return (
    <Link href="/plan/road" className="game-card game-tap block p-4">
      <span className="flex justify-between gap-2 font-display font-semibold">
        <span>Road to UTME</span>
        <span className="text-gold-ink">
          {totals.stars} of {totals.maxStars}
        </span>
      </span>
      <span className="mt-2 block h-3 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-gold" style={{ width: `${totals.maxStars ? (totals.stars / totals.maxStars) * 100 : 0}%` }} />
      </span>
      <span className="mt-2 block text-[0.8rem] text-muted-foreground">
        {totals.finished} of {totals.topics} topics finished
      </span>
    </Link>
  );
}

/** Missed topics from the weeks the student had, two at most. This week comes first. */
function CatchUp({ plan, current }: { plan: StudyPlan; current: number }) {
  const missed: { week: number; topic: PlanTopic }[] = plan.weeks
    .filter((w) => w.week >= plan.firstWeek && w.week < current && w.open)
    .flatMap((w) => w.topics.filter((t) => !isDone(t)).map((topic) => ({ week: w.week, topic })))
    .slice(0, 2);
  if (missed.length === 0) return null;
  return (
    <section aria-label="Catch up" className="game-card border-gold bg-gold-soft p-3.5">
      <p className="flex items-center gap-2 font-display text-base font-semibold text-gold-ink">
        <RotateCcw className="size-4.5" aria-hidden /> Catch up when you can
      </p>
      <p className="mt-1 mb-2.5 text-xs text-gold-ink">This week comes first.</p>
      <ul className="flex flex-col gap-2">
        {missed.map(({ week, topic }) => (
          <li key={`${week}-${topic.key}`}>
            <Link href={topicHref(week, topic)} className="block rounded-xl bg-card px-2.5 py-1.5">
              <MiniTopic topic={topic} right={<ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The weekend: the community quiz, an English game, and a mock in its weeks. None of them blocks the week. */
function Extras({ week, isCurrent }: { week: PlanWeek; isCurrent: boolean }) {
  const [today] = useState(() => Date.now());
  if (!isCurrent) return null;
  if (week.week === 14) {
    return week.mock ? <LinkRow href="/community" icon={<Trophy />} tint="bg-violet-soft text-violet" title={week.mock} sub="Early this week" /> : null;
  }
  // The quiz opens on the Saturday, 8am in Lagos.
  const saturday = Date.parse(`${week.from}T08:00:00+01:00`) + 5 * DAY;
  const mock = mockInWeek(week.from);
  return (
    <>
      <SectionLabel>Weekend extras</SectionLabel>
      {mock ? <LinkRow href="/community/mock" icon={<Trophy />} tint="bg-violet-soft text-violet" title={mock.title} sub="This weekend" /> : null}
      {mock ? null : <LinkRow
        href={`/community/${weekCode(week.week)}`}
        icon={<Users />}
        tint="bg-violet-soft text-violet"
        title="Community quiz"
        sub={today < saturday ? "Opens Saturday" : "Open now"}
      />}
      {week.english ? <LinkRow href="/games" icon={<BookOpen />} tint="bg-sky-soft text-sky" title={`English: ${week.english}`} sub="A quick game" /> : null}
      {week.mock ? <LinkRow href="/community" icon={<Trophy />} tint="bg-violet-soft text-violet" title={week.mock} sub="This weekend" /> : null}
    </>
  );
}

/** The exam has started: no new tasks, just what was done. */
function ExamTime({ plan }: { plan?: StudyPlan }) {
  const totals = plan ? planTotals(plan) : null;
  async function share() {
    const text = totals
      ? `I finished ${totals.finished} topics and won ${totals.stars} stars on my JAMB Prep study plan.`
      : "I prepared for my UTME with JAMB Prep.";
    if (navigator.share) await navigator.share({ text }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 pt-6 text-center">
      <Hero icon={<Trophy />} className="border-gold-edge bg-gold text-gold-ink" />
      <h1 className="text-3xl font-semibold">You did the work</h1>
      <p className="text-[0.95rem] text-muted-foreground">Your plan has ended. Rest well, check your exam slip and arrive early.</p>
      {totals ? (
        <StatTiles
          stats={[
            [totals.finished, "topics finished"],
            [totals.stars, "stars"],
            [totals.weeksDone, "weeks done"],
          ]}
        />
      ) : null}
      <Button size="xl" className="mt-4 w-full" onClick={share}>
        Share my journey
      </Button>
      <Link href="/practice" className={buttonVariants({ variant: "outline", size: "xl", className: "w-full" })}>
        Light practice: Quick Five
      </Link>
    </div>
  );
}
