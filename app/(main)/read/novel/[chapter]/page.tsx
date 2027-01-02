"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { PremiumChapter } from "@/components/novel/novel-ui";
import { LessonDeck, Points, prose, Terms, type DeckSlide } from "@/components/reading/deck";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePremium } from "@/hooks/use-premium";
import { useAppState } from "@/lib/app-state";
import { isChapterOpen, type NovelChapter, type NovelChapterRow, type NovelContent } from "@/lib/novel";
import { finishNovelChapter, getNovelChapter, getNovelList } from "@/lib/novel/client";
import { cn } from "@/lib/utils";

export default function NovelChapterPage() {
  const { chapter } = useParams<{ chapter: string }>();
  // A new chapter starts from the beginning.
  return <Chapter key={chapter} number={Number(chapter)} />;
}

/** One chapter in three parts: what happens, key points, then questions. */
function Chapter({ number }: { number: number }) {
  const premium = usePremium();
  const open = isChapterOpen(number, premium);
  const [chapters, setChapters] = useState<NovelChapterRow[] | null>(null);
  const [chapter, setChapter] = useState<NovelChapter | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getNovelList()
      .then((c) => live && setChapters(c))
      .catch(() => live && setError("network"));
    if (open && Number.isInteger(number)) {
      getNovelChapter(number)
        .then((c) => live && setChapter(c))
        .catch((e: Error) => live && setError(e.message));
    }
    return () => {
      live = false;
    };
  }, [number, open]);

  const row = chapters?.find((c) => c.number === number);

  if (chapters && !row) return <Notice title="There is no such chapter" />;
  if (!open || error === "premium_required") return row ? <PremiumChapter title={row.title} /> : <Loading />;
  if (error) return <Notice title="Couldn't load this chapter">Check your connection and try again.</Notice>;
  if (!chapter) return <Loading />;
  if (!chapter.content) return <Notice title={`Chapter ${number} is on the way`}>We are still writing these notes. Check back soon.</Notice>;

  return <Reader number={number} title={chapter.title} content={chapter.content} next={chapters?.find((c) => c.number === number + 1) ?? null} />;
}

function slidesOf(content: NovelContent): DeckSlide[] {
  const slides: DeckSlide[] = content.story.map((s) => ({ heading: s.heading, body: <p className={prose}>{s.text}</p> }));
  slides.push({ heading: "Remember these", body: <Points items={content.points} /> });
  slides.push({ heading: "Who is who", body: <Terms rows={content.who.map((w) => [w.name, w.what])} /> });
  if (content.sayings?.length) slides.push({ heading: "Sayings and who said them", body: <Terms rows={content.sayings.map((s) => [s.who, s.said])} /> });
  slides.push({ heading: "Lesson of the chapter", body: <p className={prose}>{content.lesson}</p> });
  return slides;
}

function Reader({ number, title, content, next }: { number: number; title: string; content: NovelContent; next: NovelChapterRow | null }) {
  const premium = usePremium();
  const { progress, setProgress } = useAppState();
  const [award, setAward] = useState<{ awarded: number; queued?: boolean } | null | undefined>(undefined);

  function finish(correct: number) {
    void finishNovelChapter(number, correct).then((r) => {
      setAward(r);
      if (r && r.awarded > 0) setProgress({ ...progress, xp: progress.xp + r.awarded });
    });
  }

  return (
    <LessonDeck
      closeHref="/read/novel"
      eyebrow={`Chapter ${number}`}
      title={title}
      slides={slidesOf(content)}
      questions={content.questions}
      xp={20}
      onFinish={finish}
      note={
        award && award.awarded > 0 ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gold-soft px-4 py-1.5 font-display text-xl font-semibold text-gold-ink">
            <Zap className="size-5 fill-gold text-gold-edge" aria-hidden />+{award.awarded} XP
          </p>
        ) : award?.queued ? (
          <p className="mt-3 text-sm text-muted-foreground">Your XP will be added when you&apos;re online.</p>
        ) : award === null ? (
          <p className="mt-3 text-sm text-destructive">Your score wasn&apos;t saved. Check your connection.</p>
        ) : null
      }
      after={
        <>
          <Link href={`/read/novel/practice/${number}-10`} className={cn(buttonVariants({ size: "xl" }), "w-full")}>
            More questions on this chapter
          </Link>
          {next ? (
            <Link href={`/read/novel/${next.number}`} className={cn(buttonVariants({ variant: "gold", size: "xl" }), "w-full")}>
              {isChapterOpen(next.number, premium) ? `Read chapter ${next.number}` : `Chapter ${next.number} (Premium)`}
            </Link>
          ) : null}
          <Link href="/read/novel" className={cn(buttonVariants({ variant: "outline", size: "xl" }), "w-full")}>
            All chapters
          </Link>
        </>
      }
    />
  );
}

function Loading() {
  return (
    <div className="mx-auto max-w-2xl space-y-3" aria-busy="true" aria-label="Loading the chapter">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

function Notice({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md pt-12 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children ? <p className="mt-2 text-muted-foreground">{children}</p> : null}
      <Link href="/read/novel" className={cn(buttonVariants({ size: "xl" }), "mt-5 w-full")}>
        All chapters
      </Link>
    </div>
  );
}
