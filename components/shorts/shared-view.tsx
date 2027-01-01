"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Blocks } from "@/components/content/blocks";
import { SharedContextPanel } from "@/components/content/shared-context";
import { SolutionView } from "@/components/content/solution-view";
import { Options, Sheet, chunky } from "@/components/shorts/parts";
import { trackOnce } from "@/lib/analytics";
import { useAppState } from "@/lib/app-state";
import { SUBJECTS } from "@/lib/catalog";
import { liftExcerpt } from "@/lib/content/excerpt";
import { MASCOT, SHORTS_BG, sharedAnswer, sharedQuestion } from "@/lib/shorts/client";
import { splitLead } from "@/lib/shorts/lead";
import type { OptionKey, PublicQuestion, QuestionReveal } from "@/lib/types";

/** One question from a friend's link. No account is needed to answer it. */
function Loader() {
  const { code } = useParams<{ code: string }>();
  const { account } = useAppState();
  const [question, setQuestion] = useState<PublicQuestion | null | undefined>(undefined);
  const [picked, setPicked] = useState<OptionKey | null>(null);
  const [reveal, setReveal] = useState<QuestionReveal | null>(null);
  const [failed, setFailed] = useState(false);
  const [explain, setExplain] = useState(false);

  useEffect(() => {
    trackOnce("share_open", {}, `share:${code}`);
    sharedQuestion(code).then(setQuestion, () => setFailed(true));
  }, [code]);

  const pick = async (key: OptionKey) => {
    setPicked(key);
    setFailed(false);
    try {
      setReveal(await sharedAnswer(code));
    } catch {
      setPicked(null);
      setFailed(true);
    }
  };

  const subject = SUBJECTS.find((s) => s.id === question?.subjectId)?.shortName;
  const right = !!reveal && picked === reveal.correctOption;
  const { lead, body } = splitLead(liftExcerpt(question?.stem ?? []));

  return (
    <div className="relative mx-auto flex h-full w-full max-w-md flex-col overflow-hidden text-white" style={{ background: SHORTS_BG[question?.subjectId ?? ""] ?? "#14532D" }}>
      <div aria-hidden className="shorts-dots absolute inset-0" />
      <header className="relative flex shrink-0 items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-1">
        <Link href="/" className="font-display text-xl font-semibold">
          JAMB <span className="text-[#FBBF24]">Prep</span>
        </Link>
        {subject ? <span className="rounded-full bg-white px-3 py-1 font-display text-[0.8125rem] font-semibold text-[#17231C]">{subject}</span> : null}
      </header>

      <div className="shorts-ink relative min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {question ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <p role="status" className="font-display text-[1.875rem] leading-tight font-semibold text-[#FBBF24]">
                {!reveal ? "Can you get this one?" : right ? "Yes! You got it" : "Not quite"}
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={reveal && right ? MASCOT.cheering : MASCOT.thinking} alt="" className="w-20 shrink-0" />
            </div>
            {question.instruction?.length ? <Blocks blocks={question.instruction} className="text-[0.9375rem] font-medium opacity-80" /> : null}
            {question.context ? (
              <div className="text-[#17231C]">
                <SharedContextPanel context={question.context} />
              </div>
            ) : null}
            {lead.length ? <Blocks blocks={lead} className="text-[0.9375rem] font-medium opacity-80" /> : null}
            <div role="heading" aria-level={1} className="font-display text-[1.5rem] leading-snug font-semibold">
              <Blocks blocks={body} />
            </div>
            <Options question={question} picked={picked} reveal={reveal} disabled={!!picked} onPick={pick} />
            {reveal?.solution?.answer ? <Blocks blocks={reveal.solution.answer} className="text-sm font-semibold" /> : null}
          </div>
        ) : (
          <p role="status" className="grid h-full place-items-center text-center font-display text-xl font-semibold">
            {failed ? "Couldn't load the question. Check your connection and refresh." : question === null ? "This question is no longer available." : "Getting the question…"}
          </p>
        )}
      </div>

      <div className="relative flex shrink-0 flex-col gap-2.5 px-4 pt-1 pb-[max(1.125rem,env(safe-area-inset-bottom))]">
        {failed && question ? <p role="alert" className="text-center text-sm font-semibold">Couldn&apos;t get the answer. Tap your choice again.</p> : null}
        {reveal || question === null ? (
          <>
            {reveal?.solution ? (
              <button type="button" onClick={() => setExplain(true)} className={chunky("quiet")}>
                Explain
              </button>
            ) : null}
            <Link href={account ? "/shorts" : "/start"} className={chunky("gold")}>
              {account ? "Keep going" : "Try more questions"}
            </Link>
            {account ? null : (
              <Link href="/register" className={chunky("white")}>
                Create a free account
              </Link>
            )}
          </>
        ) : null}
      </div>

      {explain && reveal?.solution ? (
        <Sheet title="Explanation" onClose={() => setExplain(false)}>
          <SolutionView solution={reveal.solution} selected={picked} />
        </Sheet>
      ) : null}
    </div>
  );
}

export function SharedView() {
  return (
    <Suspense fallback={<p className="grid h-full place-items-center text-white">Getting the question…</p>}>
      <Loader />
    </Suspense>
  );
}
