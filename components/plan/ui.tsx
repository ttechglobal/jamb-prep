import Link from "next/link";
import { ChevronRight, Lock } from "lucide-react";
import { SubjectIcon } from "@/components/game/game-ui";
import { StarPips } from "@/components/path/path-node";
import { subjectName, topicHref, topicStatus, topicTitle, type PlanTopic } from "@/lib/plan/client";
import { subjectStyle } from "@/lib/game/subject-style";
import { cn } from "@/lib/utils";

/** The pieces the plan screens share. Their look follows ../jambprep-design/study-plan/screens. */

const VIEWS = [
  { id: "week", label: "This week", href: "/plan" },
  { id: "road", label: "The road", href: "/plan/road" },
  { id: "all", label: "All topics", href: "/path" },
] as const;

export function PlanToggle({ active, className }: { active: (typeof VIEWS)[number]["id"]; className?: string }) {
  return (
    <nav aria-label="Plan views" className={cn("grid grid-cols-3 rounded-xl bg-muted p-0.5", className)}>
      {VIEWS.map((v) => (
        <Link
          key={v.id}
          href={v.href}
          aria-current={v.id === active ? "page" : undefined}
          className={cn(
            "rounded-[0.6rem] py-2.5 text-center font-display text-sm font-semibold",
            v.id === active ? "bg-card shadow-[0_2px_0_0_var(--border)]" : "text-muted-foreground",
          )}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}

const HEAD = {
  green: "border-primary-edge bg-primary",
  violet: "border-[#4C1D95] bg-violet",
  grey: "border-[#3C4A42] bg-[#55655C]",
};

export function WeekHead({ week, days, done, total, tone = "green" }: { week: number; days: number; done: number; total: number; tone?: keyof typeof HEAD }) {
  return (
    <header className={cn("rounded-3xl border-b-[6px] px-4 py-3.5 text-white", HEAD[tone])}>
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-[1.65rem] leading-tight font-semibold">Week {week} of 14</h1>
        <span className="text-[0.8rem] font-bold whitespace-nowrap">{days} days to UTME</span>
      </div>
      <div aria-hidden className="mt-2.5 flex gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cn("h-2.5 flex-1 rounded-full", i < done ? "bg-gold" : "bg-white/30")} />
        ))}
      </div>
      <p className="mt-2 text-[0.8rem] font-semibold">
        {done} of {total} topics done
      </p>
    </header>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="font-display text-xs font-semibold tracking-wide text-muted-foreground uppercase">{children}</p>;
}

export function SubjectLabel({ id }: { id: string }) {
  return (
    <p className="font-display text-xs font-semibold tracking-wide uppercase" style={{ color: subjectStyle(id).color }}>
      {subjectName(id)}
    </p>
  );
}

export function TopicCard({ week, topic, status }: { week: number; topic: PlanTopic; status?: string }) {
  return (
    <Link href={topicHref(week, topic)} className="game-card game-tap flex items-center gap-3 p-3.5">
      <SubjectIcon id={topic.subjectId} className="size-11" />
      <span className="min-w-0 flex-1">
        <SubjectLabel id={topic.subjectId} />
        <span className="block font-display text-base leading-tight font-semibold">{topicTitle(topic)}</span>
        <span className="mt-1.5 flex items-center gap-2">
          <StarPips count={topic.stars} className="[&_svg]:size-4" />
          <span className="text-xs font-bold text-muted-foreground">{status ?? topicStatus(topic)}</span>
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

/** A topic named on one line, with something small on the right. */
export function MiniTopic({ topic, right }: { topic: PlanTopic; right?: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2.5">
      <SubjectIcon id={topic.subjectId} className="size-8.5 rounded-lg" iconClassName="size-4" />
      <span className="min-w-0 flex-1 text-sm leading-snug font-bold">{topicTitle(topic)}</span>
      {right}
    </span>
  );
}

export function LockedTopics({ topics, label }: { topics: PlanTopic[]; label?: string }) {
  return (
    <section className="game-card flex flex-col gap-2.5 p-3.5">
      {label ? <SectionLabel>{label}</SectionLabel> : null}
      {topics.map((t) => (
        <MiniTopic key={t.key} topic={t} right={<Lock className="size-4.5 shrink-0 text-muted-foreground" aria-label="Locked" />} />
      ))}
    </section>
  );
}

export function LinkRow({ href, icon, tint, title, sub }: { href: string; icon: React.ReactNode; tint: string; title: string; sub: string }) {
  return (
    <Link href={href} className="game-card game-tap flex items-center gap-3 px-3 py-2.5">
      <span aria-hidden className={cn("grid size-9.5 shrink-0 place-items-center rounded-xl [&_svg]:size-5", tint)}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[0.95rem] leading-tight font-semibold">{title}</span>
        <span className="block text-xs text-muted-foreground">{sub}</span>
      </span>
      <ChevronRight className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

export function Note({ children, tone = "violet" }: { children: React.ReactNode; tone?: "violet" | "gold" | "green" }) {
  const tones = { violet: "bg-violet-soft text-[#4C1D95]", gold: "bg-gold-soft text-gold-ink", green: "bg-secondary text-secondary-foreground" };
  return <p className={cn("rounded-2xl px-3.5 py-3 text-[0.8rem] leading-snug font-semibold", tones[tone])}>{children}</p>;
}

/** The big round badge on the full screens. */
export function Hero({ icon, className }: { icon: React.ReactNode; className: string }) {
  return (
    <span aria-hidden className={cn("mx-auto grid size-26 shrink-0 place-items-center rounded-full border-b-8 [&_svg]:size-13", className)}>
      {icon}
    </span>
  );
}

export function StatTiles({ stats }: { stats: [number, string][] }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {stats.map(([n, label]) => (
        <div key={label} className="game-card px-1 py-2.5 text-center">
          <p className="font-display text-[1.65rem] leading-tight font-semibold text-primary">{n}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      ))}
    </div>
  );
}

/** What each score earns. The same table everywhere. */
export function StarLadder() {
  return (
    <div className="grid grid-cols-3 gap-2">
      {(
        [
          [1, "60%", "Finished"],
          [2, "70%", "Good"],
          [3, "80%", "Excellent"],
        ] as const
      ).map(([n, percent, word]) => (
        <div key={n} className="game-card px-1 py-2.5 text-center">
          <StarPips count={n} className="[&_svg]:size-4.5" />
          <p className="mt-1 font-display text-lg font-semibold">{percent}</p>
          <p className="text-xs text-muted-foreground">{word}</p>
        </div>
      ))}
    </div>
  );
}

export function PlanLoading({ failed }: { failed: boolean }) {
  if (failed) return <p className="mx-auto max-w-xl rounded-2xl bg-danger-soft p-4 text-sm">Couldn&apos;t load your study plan. Check your connection and refresh.</p>;
  return (
    <div className="mx-auto max-w-xl space-y-3" aria-busy="true" aria-label="Loading your study plan">
      <div className="h-11 animate-pulse rounded-xl bg-muted" />
      <div className="h-28 animate-pulse rounded-3xl bg-muted" />
      <div className="h-24 animate-pulse rounded-3xl bg-muted" />
      <div className="h-24 animate-pulse rounded-3xl bg-muted" />
    </div>
  );
}
