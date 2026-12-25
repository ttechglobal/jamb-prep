"use client";

import Link from "next/link";
import { ArrowLeft, Check, ChevronRight, Lock, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { BookMark } from "@/components/novel/novel-ui";
import { PracticeCard } from "@/components/reading/deck";
import { Skeleton } from "@/components/ui/skeleton";
import { usePremium } from "@/hooks/use-premium";
import { FREE_CHAPTERS, isChapterOpen, MOCK_MINUTES, NOVEL_AUTHOR, NOVEL_TITLE, type NovelChapterRow } from "@/lib/novel";
import { getNovelList } from "@/lib/novel/client";
import { cn } from "@/lib/utils";

/** The novel's chapters. All eleven are named; a free account opens the first two. */
export default function NovelPage() {
  const premium = usePremium();
  const [chapters, setChapters] = useState<NovelChapterRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    getNovelList()
      .then((c) => live && setChapters(c))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const finished = chapters?.filter((c) => c.best !== null).length ?? 0;
  const next = chapters?.find((c) => c.best === null && c.ready && isChapterOpen(c.number, premium));

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/read" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Read
      </Link>
      <header className="mt-1 flex items-center gap-3.5">
        <BookMark />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight font-semibold sm:text-3xl">{NOVEL_TITLE}</h1>
          <p className="text-sm text-muted-foreground">
            {NOVEL_AUTHOR}
            {chapters ? ` · ${chapters.length} chapters` : ""}
          </p>
          {chapters ? (
            <p className="text-sm font-bold">
              {finished} of {chapters.length} chapters finished
            </p>
          ) : null}
        </div>
      </header>

      <Link href="/read/novel/practice/mock" className="game-card mt-4 flex min-h-16 items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-muted/60">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gold-soft text-gold-ink">
          {premium ? <Timer className="size-5" strokeWidth={2.4} /> : <Lock className="size-4" strokeWidth={2.6} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display leading-tight font-semibold">Novel mock</span>
          <span className="block text-xs text-muted-foreground">
            20 questions from the whole book, {MOCK_MINUTES} minutes{premium ? "" : " · Premium"}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>

      <PracticeCard base={`/read/novel/practice/${premium ? "book" : FREE_CHAPTERS}`} from={premium ? "From the whole novel" : `Free: from chapter ${FREE_CHAPTERS}. Premium covers the whole book`} />

      {failed ? (
        <div className="game-card mt-4 p-5 text-center">
          <p className="font-display text-lg font-semibold">Couldn&apos;t load the chapters</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-2 min-h-11 px-3 font-semibold text-primary hover:underline">
            Try again
          </button>
        </div>
      ) : !chapters ? (
        <Skeleton className="mt-4 h-96 w-full" />
      ) : (
        <ol className="game-card mt-4 divide-y-2 overflow-hidden">
          {chapters.map((c) => {
            const open = isChapterOpen(c.number, premium);
            const done = c.best !== null;
            const note = done ? `${c.best} of ${c.total} correct` : !open ? "" : !c.ready ? "On the way" : c.number === next?.number ? "Up next" : "";
            return (
              <li key={c.number}>
                <Link href={`/read/novel/${c.number}`} className="flex min-h-14 items-center gap-3 px-3.5 py-2 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none">
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full font-display text-sm font-semibold",
                      done ? "bg-primary text-primary-foreground" : open ? "bg-[#DBEAFE] text-[#1D4ED8]" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {done ? <Check className="size-4" strokeWidth={3.5} /> : open ? c.number : <Lock className="size-3.5" strokeWidth={2.6} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block font-display leading-tight font-semibold", !open && "text-muted-foreground")}>
                      {c.number}. {c.title}
                    </span>
                    {note ? <span className="block text-xs text-muted-foreground">{note}</span> : null}
                    {!open ? <span className="sr-only">On Premium</span> : null}
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
