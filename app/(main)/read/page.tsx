"use client";

import Link from "next/link";
import { BookOpen, ChevronRight, Lock, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { TrackView } from "@/components/analytics/track-view";
import { SubjectIcon } from "@/components/game/game-ui";
import { SetTextsCard } from "@/components/literature/literature-ui";
import { NovelCard } from "@/components/novel/novel-ui";
import { StudyTabs } from "@/components/study/study-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { usePremium } from "@/hooks/use-premium";
import { finishedCount, lessonCount, useReadData } from "@/hooks/use-read-data";
import { useReadSuggestions, type SuggestionWhy } from "@/hooks/use-read-suggestions";
import { isFreeTopicIndex } from "@/lib/free-access";
import { SUBJECTS } from "@/lib/catalog";
import type { NovelChapterRow } from "@/lib/novel";
import { getNovelList } from "@/lib/novel/client";
import { prefetchLesson } from "@/lib/read/client";
import { getLastRead, type LastRead } from "@/lib/read/last";
import type { ReadSubject } from "@/lib/read/types";
import { shortTitle } from "@/lib/read/title";
import { cn } from "@/lib/utils";

/**
 * Read: pick a subject. The hub is only subjects, as cards with progress, plus one card to carry on reading.
 * Topics live one tap further in, on the subject page. Typing in the search box lists matching lessons across every
 * subject instead.
 */
export default function ReadPage() {
  const { subjects, catalogue, failed, done, mine } = useReadData();
  const [query, setQuery] = useState("");
  const premium = usePremium();
  const [last, setLast] = useState<LastRead | null>(null);
  const [novel, setNovel] = useState<NovelChapterRow[] | null>(null);

  useEffect(() => {
    let live = true;
    // Without the list the card still shows and opens; only its progress line is missing.
    getNovelList()
      .then((c) => live && setNovel(c))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the last lesson is kept in the browser, so it is read after the first render
    setLast(getLastRead());
  }, []);

  const q = query.trim().toLowerCase();
  const suggestions = useReadSuggestions({ catalogue, done, subjectIds: mine, premium, enabled: !q });
  const yours = subjects.filter((s) => mine.includes(s.subjectId ?? ""));
  const comingSoon = mine
    .filter((id) => !subjects.some((s) => s.subjectId === id))
    .map((id) => SUBJECTS.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const results = q
    ? subjects.flatMap((s) =>
        s.topics.flatMap((t) =>
          t.lessons.filter((l) => `${l.title} ${l.description} ${t.title} ${s.name}`.toLowerCase().includes(q)).map((l) => ({ s, t, l })),
        ),
      )
    : [];

  const showContinue = last && !q && subjects.some((s) => s.topics.some((t) => t.lessons.some((l) => l.id === last.id)));
  const lastSubject = last ? subjects.find((s) => s.slug === last.subjectSlug) : undefined;

  return (
    <div>
      <TrackView name="read_view" />
      <StudyTabs active="read" />
      <header>
        <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">Read</h1>
        <p className="mt-0.5 text-muted-foreground">Read on a topic, then practise it.</p>
      </header>

      {q ? null : (
        <div className="mt-4">
          <NovelCard chapters={novel} premium={premium} />
        </div>
      )}

      {catalogue === null && !failed ? (
        <div className="mt-5 space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-16 w-full" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
          </div>
        </div>
      ) : null}

      {failed ? (
        <div className="game-card mt-5 p-5 text-center">
          <p className="font-display text-lg font-semibold">Couldn&apos;t load the notes</p>
          <p className="mt-0.5 text-sm text-muted-foreground">Check your connection and try again.</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-3 min-h-11 px-3 font-semibold text-primary hover:underline">
            Try again
          </button>
        </div>
      ) : null}

      {catalogue && subjects.length === 0 ? (
        <div className="game-card mt-5 p-5 text-center">
          <BookOpen className="mx-auto size-8 text-sky" aria-hidden />
          <p className="mt-2 font-display text-lg font-semibold">Notes are on their way</p>
          <p className="text-sm text-muted-foreground">New topics are added all the time. Check back soon.</p>
        </div>
      ) : null}

      {subjects.length > 0 ? (
        <div className="mt-4 flex flex-col gap-5">
          <label className="relative block lg:max-w-lg">
            <span className="sr-only">Search the notes</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search topics"
              className="h-12 w-full rounded-2xl border-2 bg-card pr-3 pl-11 text-base focus-visible:border-primary focus-visible:outline-none"
            />
          </label>

          {q ? (
            results.length > 0 ? (
              <ul className="game-card divide-y-2 overflow-hidden lg:max-w-2xl">
                {results.slice(0, 40).map(({ s, t, l }) => (
                  <li key={l.id}>
                    <Link
                      href={`/read/${l.id}`}
                      onPointerEnter={() => prefetchLesson(l.id, l.format)}
                      className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                    >
                      {s.subjectId ? <SubjectIcon id={s.subjectId} className="size-9 rounded-lg" iconClassName="size-4" /> : null}
                      <span className="min-w-0 flex-1">
                        <span className="block font-display leading-tight font-semibold">{shortTitle(l.title)}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {s.name} · {t.title}
                        </span>
                      </span>
                      {!premium && !isFreeTopicIndex(s.topics.indexOf(t)) ? (
                        <Lock className="size-4 shrink-0 text-muted-foreground" aria-label="On Premium" />
                      ) : (
                        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Nothing matches &ldquo;{query.trim()}&rdquo; yet.</p>
            )
          ) : (
            <>
              {showContinue && last ? (
                <Link
                  href={`/read/${last.id}`}
                  onPointerEnter={() => prefetchLesson(last.id, "embed")}
                  className="flex items-center gap-3 rounded-2xl border-2 border-b-[5px] border-[#075985] bg-sky p-3.5 text-white transition active:translate-y-0.5 lg:max-w-2xl"
                >
                  <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/20">
                    <BookOpen className="size-6" strokeWidth={2.2} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold tracking-wide opacity-85">PICK UP WHERE YOU LEFT OFF</span>
                    <span className="block truncate font-display text-lg leading-tight font-semibold">{shortTitle(last.title)}</span>
                    <span className="block truncate text-xs opacity-85">{[lastSubject?.name, last.topic].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="shrink-0 rounded-xl bg-white px-3.5 py-2 font-display text-sm font-semibold text-sky">Go</span>
                </Link>
              ) : null}

              {yours.length > 0 || comingSoon.length > 0 ? (
                <section aria-label="Your subjects" className="order-2">
                  <h2 className="mb-2.5 font-display text-lg font-semibold">Your subjects</h2>
                  <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {yours.map((s) => (
                      <li key={s.slug}>
                        <SubjectCard subject={s} read={finishedCount(s, done)} />
                      </li>
                    ))}
                    {comingSoon.map((s) => (
                      <li key={s.id}>
                        <div className="game-card flex h-full flex-col gap-3 p-3.5 opacity-60">
                          <SubjectIcon id={s.id} className="size-10" />
                          <span>
                            <span className="block font-display text-base leading-tight font-semibold">{s.shortName}</span>
                            <span className="block text-xs text-muted-foreground">Coming soon</span>
                          </span>
                        </div>
                      </li>
                    ))}
                    {mine.includes("literature") ? (
                      <li>
                        <SetTextsCard />
                      </li>
                    ) : null}
                  </ul>
                </section>
              ) : null}

              {/* On a phone it comes before the subjects; from the sm breakpoint up it sits after them. */}
              {suggestions && suggestions.length > 0 ? (
                <section aria-label="What to read next" className="order-1 sm:order-3">
                  <h2 className="mb-2.5 font-display text-lg font-semibold">What to read next</h2>
                  <ul className="game-card divide-y-2 overflow-hidden lg:max-w-2xl">
                    {suggestions.map((r) => (
                      <li key={r.lessonId}>
                        <Link
                          href={`/read/${r.lessonId}`}
                          onPointerEnter={() => prefetchLesson(r.lessonId, "embed")}
                          className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                        >
                          {r.subjectId ? <SubjectIcon id={r.subjectId} className="size-9 rounded-lg" iconClassName="size-4" /> : null}
                          <span className="min-w-0 flex-1">
                            <span className="block font-display leading-tight font-semibold">{shortTitle(r.title)}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {r.subjectName} · {r.topic}
                            </span>
                          </span>
                          <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold", WHY[r.why].tint)}>{WHY[r.why].label}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

const WHY: Record<SuggestionWhy, { label: string; tint: string }> = {
  weak: { label: "Needs work", tint: "bg-flame-soft text-flame" },
  asked: { label: "Often asked", tint: "bg-gold-soft text-gold-ink" },
};

function SubjectCard({ subject, read }: { subject: ReadSubject; read: number }) {
  const total = lessonCount(subject);
  return (
    <Link
      href={`/read/subject/${subject.slug}`}
      className={cn(
        "game-card game-tap flex h-full flex-col gap-3 p-3.5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      )}
    >
      {subject.subjectId ? (
        <SubjectIcon id={subject.subjectId} className="size-10" />
      ) : (
        <span aria-hidden className="grid size-10 place-items-center rounded-xl bg-sky-soft text-sky">
          <BookOpen className="size-5" />
        </span>
      )}
      <span className="min-w-0">
        <span className="block font-display text-base leading-tight font-semibold">{subject.name}</span>
        <span className="block text-xs text-muted-foreground">
          {read > 0 ? `${read} of ${total} read` : `${total} ${total === 1 ? "lesson" : "lessons"}`}
        </span>
      </span>
      <span className="mt-auto h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <span className="block h-full rounded-full bg-primary" style={{ width: `${total ? (read / total) * 100 : 0}%` }} />
      </span>
    </Link>
  );
}
