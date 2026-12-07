"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, ChevronDown, Lock } from "lucide-react";
import { useState } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { UpsellDialog } from "@/components/premium/upsell-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { usePremium } from "@/hooks/use-premium";
import { finishedCount, lessonCount, useReadData } from "@/hooks/use-read-data";
import { FREE_TOPIC_LIMIT, isFreeTopicIndex } from "@/lib/free-access";
import { prefetchLesson } from "@/lib/read/client";
import { nextUnread } from "@/lib/read/next";
import { shortTitle } from "@/lib/read/title";
import { cn } from "@/lib/utils";

type Filter = "all" | "unread" | "finished";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "finished", label: "Finished" },
];

/**
 * One subject: a banner with overall progress, a "Next up" card, and the topics. Each topic has a status circle (a
 * tick when finished, a ring while in progress, its number when untouched). One topic is open at a time, showing its
 * lessons as a connected trail with the next lesson to read marked.
 */
export default function ReadSubjectPage() {
  const { slug } = useParams<{ slug: string }>();
  const { catalogue, subjects, failed, done } = useReadData();
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);
  const [upsell, setUpsell] = useState(false);
  const premium = usePremium();

  const subject = subjects.find((s) => s.slug === slug);

  if (failed) return <Notice>Couldn&apos;t load the notes. Check your connection and try again.</Notice>;
  if (catalogue === null) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }
  if (!subject) return <Notice>We couldn&apos;t find that subject.</Notice>;

  const total = lessonCount(subject);
  const read = finishedCount(subject, done);
  const pct = total ? Math.round((read / total) * 100) : 0;
  const up = nextUnread(subject, done, premium);

  const topics = subject.topics.filter((t) => {
    const n = t.lessons.filter((l) => done.has(l.id)).length;
    return filter === "all" ? true : filter === "finished" ? n === t.lessons.length : n < t.lessons.length;
  });
  // The topic being worked on starts open until the student opens another.
  const open = openId === undefined ? (up?.topic.id ?? null) : openId;

  return (
    <div className="lg:max-w-3xl">
      <Link href="/read" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> All subjects
      </Link>

      <section className="mt-1 flex items-center gap-4 rounded-2xl border-2 border-b-[5px] border-primary-edge bg-primary p-4 text-primary-foreground">
        <span
          role="img"
          aria-label={`${pct} percent read`}
          className="grid size-16 shrink-0 place-items-center rounded-full"
          style={{ background: `conic-gradient(var(--gold) ${pct}%, rgb(255 255 255 / 0.25) 0)` }}
        >
          <span className="grid size-12 place-items-center rounded-full bg-primary font-display text-[0.95rem] font-semibold">{pct}%</span>
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight font-semibold">{subject.name}</h1>
          <p className="text-sm opacity-90">
            {read} of {total} {total === 1 ? "lesson" : "lessons"} read
          </p>
        </div>
        {subject.subjectId ? <SubjectIcon id={subject.subjectId} className="hidden size-12 sm:grid" iconClassName="size-6" /> : null}
      </section>

      {up ? (
        <Link
          href={`/read/${up.lesson.id}`}
          onPointerEnter={() => prefetchLesson(up.lesson.id, up.lesson.format)}
          className="mt-3 flex items-center gap-3 rounded-2xl border-2 border-b-[5px] border-gold-edge/40 bg-gold-soft p-3.5 transition active:translate-y-0.5"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold tracking-wide text-gold-ink">{read > 0 ? "NEXT UP" : "START HERE"}</span>
            <span className="block truncate font-display text-lg leading-tight font-semibold">{shortTitle(up.lesson.title)}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {up.topic.title}
              {up.lesson.minutes ? ` · ${up.lesson.minutes} min` : ""}
            </span>
          </span>
          <span className="shrink-0 rounded-xl border-b-4 border-gold-edge bg-gold px-3.5 py-2 font-display text-sm font-semibold text-gold-ink">Read</span>
        </Link>
      ) : read > 0 ? (
        <p className="mt-3 rounded-xl bg-secondary px-3 py-2.5 text-sm font-medium text-secondary-foreground">You have read everything here. Nice work.</p>
      ) : null}

      <UpsellDialog open={upsell} onClose={() => setUpsell(false)} what="This topic" />

      <div role="group" aria-label="Show" className="mt-4 flex gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "min-h-10 rounded-full border-2 px-4 text-sm font-semibold transition-colors",
              filter === f.id ? "border-primary bg-secondary text-primary" : "bg-card text-muted-foreground hover:bg-muted",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <ul className="mt-3 flex flex-col gap-2.5">
        {topics.map((t, index) => {
          const n = t.lessons.filter((l) => done.has(l.id)).length;
          const all = n === t.lessons.length;
          const locked = !premium && !isFreeTopicIndex(subject.topics.indexOf(t));
          const isOpen = !locked && open === t.id;
          const panel = `topic-${t.id}`;
          const current = up?.lesson.id;
          return (
            <li key={t.id} className="game-card overflow-hidden">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panel}
                onClick={() => (locked ? setUpsell(true) : setOpenId(isOpen ? null : t.id))}
                className="flex min-h-16 w-full items-center gap-3 px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
              >
                {locked ? (
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                    <Lock className="size-4" strokeWidth={2.4} />
                  </span>
                ) : (
                  <Status n={n} count={t.lessons.length} index={subject.topics.indexOf(t) + 1 || index + 1} />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[1.05rem] leading-tight font-semibold">{t.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t.lessons.length} {t.lessons.length === 1 ? "lesson" : "lessons"}
                    {locked ? " · Premium" : all ? " · all read" : n > 0 ? ` · ${n} read` : ""}
                  </span>
                </span>
                {locked ? null : <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} aria-hidden />}
              </button>

              {isOpen ? (
                <ol id={panel} className="border-t-2 py-1">
                  {t.lessons.map((l, i) => {
                    const isRead = done.has(l.id);
                    const isNext = l.id === current;
                    return (
                      <li key={l.id} className="relative">
                        {/* The trail: a line through the dots, cut short above the first and below the last. */}
                        <span aria-hidden className={cn("absolute left-[1.65rem] w-0.5 bg-border", i === 0 ? "top-1/2" : "top-0", i === t.lessons.length - 1 ? "bottom-1/2" : "bottom-0")} />
                        <Link
                          href={`/read/${l.id}`}
                          onPointerEnter={() => prefetchLesson(l.id, l.format)}
                          onFocus={() => prefetchLesson(l.id, l.format)}
                          className="relative flex min-h-14 items-center gap-3.5 py-2 pr-4 pl-5 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                        >
                          <span
                            aria-hidden
                            className={cn("size-3.5 shrink-0 rounded-full border-[3px]", isRead ? "border-primary bg-primary" : isNext ? "border-gold bg-gold" : "border-border bg-card")}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[0.95rem] leading-tight font-bold">{shortTitle(l.title)}</span>
                            <span className="block text-xs text-muted-foreground">
                              {isRead ? "Read" : l.minutes ? `${l.minutes} min read` : "Short read"}
                            </span>
                          </span>
                          {isNext ? <span className="shrink-0 rounded-full bg-gold-soft px-2 py-0.5 text-[0.65rem] font-extrabold text-gold-ink">NEXT</span> : null}
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              ) : null}
            </li>
          );
        })}
      </ul>

      {!premium && subject.topics.length > FREE_TOPIC_LIMIT ? (
        <Link href="/upgrade" className="mt-3 block rounded-2xl bg-gold-soft px-3.5 py-3 text-[0.8rem] leading-snug font-semibold text-gold-ink">
          Three topics are free. Premium opens every lesson and your full study plan.
        </Link>
      ) : null}

      {topics.length === 0 ? (
        <p className="mt-4 text-muted-foreground">{filter === "finished" ? "Nothing finished yet. Your first lesson is above." : "Nothing left to read here."}</p>
      ) : null}
    </div>
  );
}

/** A tick when every lesson is read, a filling ring part-way, the topic's number when untouched. */
function Status({ n, count, index }: { n: number; count: number; index: number }) {
  if (n === count && count > 0) {
    return (
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
        <Check className="size-4" strokeWidth={3} />
      </span>
    );
  }
  if (n > 0) {
    return (
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full"
        style={{ background: `conic-gradient(var(--primary) ${(n / count) * 100}%, var(--muted) 0)` }}
      >
        <span className="grid size-6.5 place-items-center rounded-full bg-card font-display text-[0.7rem] font-semibold text-primary">
          {n}/{count}
        </span>
      </span>
    );
  }
  return (
    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-sky-soft font-display text-sm font-semibold text-sky">
      {index}
    </span>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md pt-10 text-center">
      <p className="text-muted-foreground">{children}</p>
      <Link href="/read" className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
        Back to all subjects
      </Link>
    </div>
  );
}
