"use client";

import { Bookmark } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Blocks } from "@/components/content/blocks";
import { SharedContextPanel } from "@/components/content/shared-context";
import { SolutionView } from "@/components/content/solution-view";
import { SubjectIcon } from "@/components/game/game-ui";
import { OptionList } from "@/components/session/option-list";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SUBJECTS } from "@/lib/catalog";
import { liftExcerpt } from "@/lib/content/excerpt";
import { savedQuestions, toggleSaved } from "@/lib/shorts/client";

type Saved = Awaited<ReturnType<typeof savedQuestions>>;

export default function SavedPage() {
  const [items, setItems] = useState<Saved | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    savedQuestions().then(setItems, () => setFailed(true));
  }, []);

  const remove = async (id: string) => {
    try {
      await toggleSaved(id);
      setItems((list) => list!.filter((i) => i.question.id !== id));
    } catch {
      toast.error("Couldn't remove it. Check your connection and try again.");
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-5">
      <h1 className="text-3xl font-semibold">Saved questions</h1>
      {failed ? (
        <p role="alert" className="game-card p-4">
          Couldn&apos;t load your saved questions. Check your connection and refresh.
        </p>
      ) : !items ? (
        <div aria-busy="true" aria-label="Loading" className="space-y-3">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
      ) : !items.length ? (
        <div className="game-card p-5 text-center">
          <p className="text-muted-foreground">Nothing saved yet. Tap Save on a question in Shorts and it will be here.</p>
          <Link href="/shorts" className={buttonVariants({ size: "xl", className: "mt-4 w-full" })}>
            Open Shorts
          </Link>
        </div>
      ) : (
        items.map(({ question, reveal }) => (
          <article key={question.id} className="game-card space-y-3 p-4">
            <div className="flex items-center gap-2">
              <SubjectIcon id={question.subjectId} className="size-8 rounded-lg" iconClassName="size-4" />
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">
                {SUBJECTS.find((s) => s.id === question.subjectId)?.shortName}
                {question.topicName ? <span className="font-normal text-muted-foreground"> · {question.topicName}</span> : null}
              </p>
              <button type="button" onClick={() => remove(question.id)} className="inline-flex h-10 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
                <Bookmark className="size-3.5 fill-current" aria-hidden /> Remove
              </button>
            </div>
            {question.context ? <SharedContextPanel context={question.context} /> : null}
            {question.instruction?.length ? <Blocks blocks={question.instruction} className="text-sm font-medium italic text-muted-foreground" /> : null}
            <Blocks blocks={liftExcerpt(question.stem)} className="font-semibold" />
            <OptionList question={question} selected={null} reveal={reveal} still disabled onSelect={() => {}} />
            {reveal?.solution ? (
              <details>
                <summary className="min-h-11 cursor-pointer py-2 font-semibold text-primary">Explanation</summary>
                <SolutionView solution={reveal.solution} />
              </details>
            ) : null}
          </article>
        ))
      )}
    </div>
  );
}
