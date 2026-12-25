"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { ArrowLeft, Check, ChevronRight, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { PracticeCard } from "@/components/reading/deck";
import { Skeleton } from "@/components/ui/skeleton";
import { usePremium } from "@/hooks/use-premium";
import { findText, isPartOpen, isTextFree, LAST_FREE_PART, type LiteraturePartRow } from "@/lib/literature";
import { getLiteratureList } from "@/lib/literature/client";
import { cn } from "@/lib/utils";

/** One text: its parts in order, then practice on the whole of it. */
export default function LiteratureTextPage() {
  const { text } = useParams<{ text: string }>();
  const premium = usePremium();
  const [parts, setParts] = useState<LiteraturePartRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const found = findText(text);

  useEffect(() => {
    let live = true;
    getLiteratureList(text)
      .then((p) => live && setParts(p))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [text]);

  if (!found) notFound();

  const free = premium || isTextFree(text);
  // Free practice comes from the last free part this text has: a short poem has only part 0.
  const lastFree = Math.max(0, ...(parts ?? []).filter((p) => p.part <= LAST_FREE_PART).map((p) => p.part));

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/read/literature" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Literature texts
      </Link>
      <h1 className="text-3xl leading-tight font-semibold">{found.title}</h1>
      <p className="text-muted-foreground">{found.author}</p>

      {failed ? (
        <div className="game-card mt-4 p-5 text-center">
          <p className="font-display text-lg font-semibold">Couldn&apos;t load the notes</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-2 min-h-11 px-3 font-semibold text-primary hover:underline">
            Try again
          </button>
        </div>
      ) : !parts ? (
        <Skeleton className="mt-4 h-96 w-full" />
      ) : (
        <>
          <ol className="game-card mt-4 divide-y-2 overflow-hidden">
            {parts.map((p) => {
              const open = isPartOpen(text, p.part, premium);
              const done = p.best !== null;
              return (
                <li key={p.part}>
                  <Link href={`/read/literature/${text}/${p.part}`} className="flex min-h-14 items-center gap-3 px-3.5 py-2 transition-colors hover:bg-muted/60">
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-full font-display text-sm font-semibold",
                        done ? "bg-primary text-primary-foreground" : open ? "bg-[#EDE9FE] text-[#6D28D9]" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {done ? <Check className="size-4" strokeWidth={3.5} /> : open ? p.part || "★" : <Lock className="size-3.5" strokeWidth={2.6} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block font-display leading-tight font-semibold", !open && "text-muted-foreground")}>{p.title}</span>
                      {done ? <span className="block text-xs text-muted-foreground">{`${p.best} of ${p.total} correct`}</span> : null}
                      {!open ? <span className="sr-only">On Premium</span> : null}
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ol>

          <PracticeCard base={`/read/literature/${text}/practice/${free ? "all" : lastFree}`} from={free ? `From ${found.title}` : `Free: from “${parts?.find((p) => p.part === lastFree)?.title ?? "the first part"}”. Premium covers the whole text`} />
        </>
      )}
    </div>
  );
}
