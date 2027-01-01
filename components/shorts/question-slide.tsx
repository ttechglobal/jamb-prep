"use client";

import { ChevronUp, MessageCircle, Send } from "lucide-react";
import { Blocks } from "@/components/content/blocks";
import { Options, chunky } from "@/components/shorts/parts";
import { liftExcerpt } from "@/lib/content/excerpt";
import { MASCOT, type Why } from "@/lib/shorts/client";
import { splitLead } from "@/lib/shorts/lead";
import type { OptionKey, PublicQuestion, QuestionReveal } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface Answered {
  /** Null when skipped. */
  picked: OptionKey | null;
  reveal: QuestionReveal;
}

/** A plain word with its icon: no box, so it takes little room. */
function Word({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex h-9 items-center gap-1.5 rounded-lg px-3 font-display text-[0.9375rem] font-semibold focus-visible:outline-3 focus-visible:outline-[#FBBF24]">
      <span aria-hidden>{children}</span>
      {label}
    </button>
  );
}

export function QuestionSlide({
  question,
  why,
  answer,
  pending,
  busy,
  onPick,
  onSkip,
  onContinue,
  onExplain,
  onShare,
  onChangeSubject,
}: {
  question: PublicQuestion;
  why: Why;
  answer: Answered | null;
  pending: OptionKey | null;
  busy: boolean;
  onPick: (key: OptionKey) => void;
  onSkip: () => void;
  onContinue: () => void;
  onExplain: () => void;
  onShare: () => void;
  onChangeSubject: () => void;
}) {
  const right = !!answer && answer.picked === answer.reveal.correctOption;
  const skipped = !!answer && answer.picked === null;
  const line = answer?.reveal.solution?.answer;
  // A long question is set smaller, so more of it is on screen with the options.
  const { lead, body } = splitLead(liftExcerpt(question.stem));
  const long = JSON.stringify(body).length > 260;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Top-aligned, short or long. The feed reads data-scroll to know when a swipe is not a scroll. */}
      <div data-scroll className="shorts-ink min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pt-3 pb-3">
        {/* Only the question. The one note kept says something the question cannot: they have met it and missed it. */}
        {why === "missed" && !answer ? <p className="text-[0.8125rem] font-bold text-[#FDE68A]">You missed this before</p> : null}

        {answer ? (
          <div className="flex items-end justify-between gap-3">
            <p role="status" className={cn("font-display text-[1.875rem] leading-none font-semibold", right ? "text-[#FBBF24]" : skipped ? "text-white" : "text-[#FCA5A5]")}>
              {right ? "Yes! You got it" : skipped ? "Here's the answer" : "Not quite"}
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={right ? MASCOT.cheering : MASCOT.thinking} alt="" className="w-11 shrink-0" />
          </div>
        ) : null}
        {question.work ? (
          <p className="text-sm font-semibold text-[#FDE68A]">
            From the novel: {question.work.title}
            {question.work.reference ? ` · ${question.work.reference}` : ""}
          </p>
        ) : null}
        {question.instruction?.length ? <Blocks blocks={question.instruction} className="text-[0.9375rem] font-medium opacity-80" /> : null}
        {lead.length ? <Blocks blocks={lead} className="text-[0.9375rem] font-medium opacity-80" /> : null}
        <div role="heading" aria-level={2} className={cn("font-display leading-snug font-semibold text-pretty", long ? "text-[1.1875rem]" : "text-[1.5rem]")}>
          <Blocks blocks={body} />
        </div>
        <Options question={question} picked={answer ? answer.picked : pending} reveal={answer?.reveal ?? null} disabled={busy} onPick={onPick} />
        {answer && line?.length ? <Blocks blocks={line} className="px-0.5 text-sm font-semibold" /> : null}
        {answer && !right ? <p className="px-0.5 text-[0.8125rem] font-bold text-[#FDE68A]">We&apos;ll bring this one back.</p> : null}
      </div>

      <div className="shrink-0 px-4 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="mb-1.5 flex justify-center gap-4">
          {answer ? (
            <Word label="Explain" onClick={onExplain}>
              <MessageCircle className="size-[1.1875rem]" />
            </Word>
          ) : null}
          <Word label="Share" onClick={onShare}>
            <Send className="size-[1.1875rem]" />
          </Word>
        </div>
        {answer ? (
          <button type="button" onClick={onContinue} className={chunky("gold")}>
            Continue
          </button>
        ) : (
          <button type="button" onClick={onSkip} disabled={busy} className={chunky("quiet")}>
            Skip and show answer
          </button>
        )}
        {/* A button as well as a hint, for a computer or anyone who does not swipe. */}
        <button type="button" onClick={onChangeSubject} className="mx-auto mt-1 flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold opacity-70">
          <ChevronUp className="size-3.5" aria-hidden /> Swipe up for another subject
        </button>
      </div>
    </div>
  );
}
