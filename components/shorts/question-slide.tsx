"use client";

import { Bookmark, Flag, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { Blocks } from "@/components/content/blocks";
import { SubjectIcon } from "@/components/game/game-ui";
import { Options, chunky } from "@/components/shorts/parts";
import { SUBJECTS } from "@/lib/catalog";
import { liftExcerpt } from "@/lib/content/excerpt";
import { MASCOT, WHY_LABEL, type Why } from "@/lib/shorts/client";
import type { OptionKey, PublicQuestion, QuestionReveal } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface Answered {
  /** Null when skipped. */
  picked: OptionKey | null;
  reveal: QuestionReveal;
}

function Rail({ label, onClick, dim, children }: { label: string; onClick: () => void; dim?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cn("flex w-14 flex-col items-center gap-0.5 font-display text-xs font-semibold", dim && "opacity-50")}>
      <span aria-hidden className="grid size-11 place-items-center rounded-2xl border-b-4 border-black/25 bg-white/15">
        {children}
      </span>
      {label}
    </button>
  );
}

export function QuestionSlide({
  question,
  why,
  saved,
  answer,
  pending,
  busy,
  onPick,
  onSkip,
  onContinue,
  onExplain,
  onSave,
  onShare,
  onReport,
}: {
  question: PublicQuestion;
  why: Why;
  saved: boolean;
  answer: Answered | null;
  pending: OptionKey | null;
  busy: boolean;
  onPick: (key: OptionKey) => void;
  onSkip: () => void;
  onContinue: () => void;
  onExplain: () => void;
  onSave: () => void;
  onShare: () => void;
  onReport: () => void;
}) {
  const subject = SUBJECTS.find((s) => s.id === question.subjectId)?.shortName;
  const right = !!answer && answer.picked === answer.reveal.correctOption;
  const skipped = !!answer && answer.picked === null;
  const line = answer?.reveal.solution?.answer;
  // A long question is set smaller, so more of it is on screen with the options.
  const long = JSON.stringify(question.stem).length > 260;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shorts-ink min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3">
        <div className="flex min-h-full flex-col justify-end gap-3 pt-3">
          {answer ? (
            <p role="status" className={cn("font-display text-[2.125rem] leading-none font-semibold", right ? "text-[#FBBF24]" : skipped ? "text-white" : "text-[#FCA5A5]")}>
              {right ? "Yes! You got it" : skipped ? "Here's the answer" : "Not quite"}
            </p>
          ) : null}
          {question.work ? (
            <p className="text-sm font-semibold text-[#FDE68A]">
              From the novel: {question.work.title}
              {question.work.reference ? ` · ${question.work.reference}` : ""}
            </p>
          ) : null}
          {question.instruction?.length ? <Blocks blocks={question.instruction} className="text-sm font-medium italic opacity-85" /> : null}
          <div role="heading" aria-level={2} className={cn("font-display leading-snug font-semibold text-pretty", long ? "text-[1.1875rem]" : "text-[1.5rem]")}>
            <Blocks blocks={liftExcerpt(question.stem)} />
          </div>
          <div className="pr-[4.25rem]">
            <Options question={question} picked={answer ? answer.picked : pending} reveal={answer?.reveal ?? null} disabled={busy} onPick={onPick} />
            {answer && line?.length ? <Blocks blocks={line} className="mt-2.5 px-0.5 text-sm font-semibold" /> : null}
            {answer && !right ? <p className="mt-2 px-0.5 text-[0.8125rem] font-bold text-[#FDE68A]">We&apos;ll bring this one back.</p> : null}
          </div>
        </div>
      </div>

      <div className="relative shrink-0 px-4 pb-[max(1.125rem,env(safe-area-inset-bottom))]">
        {answer ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={right ? MASCOT.cheering : MASCOT.thinking} alt="" className="absolute right-2 bottom-[23rem] w-[4.5rem]" />
        ) : null}
        <div className="absolute right-3 bottom-[5.25rem] flex flex-col gap-1.5">
          <Rail label="Explain" dim={!answer} onClick={() => (answer ? onExplain() : toast("Answer it first, or skip to see the answer."))}>
            <MessageCircle className="size-6" />
          </Rail>
          <Rail label={saved ? "Saved" : "Save"} onClick={onSave}>
            <Bookmark className={cn("size-6", saved && "fill-white")} />
          </Rail>
          <Rail label="Share" onClick={onShare}>
            <Send className="size-6" />
          </Rail>
          <Rail label="Report" onClick={onReport}>
            <Flag className="size-6" />
          </Rail>
        </div>
        <div className="mb-3 min-h-[4.75rem] pr-[4.25rem]">
          <div className="flex items-center gap-2.5">
            <SubjectIcon id={question.subjectId} className="size-10 rounded-xl" />
            <div className="min-w-0 leading-tight">
              <p className="font-display text-[1.0625rem] font-semibold">{subject}</p>
              {question.topicName ? <p className="truncate text-[0.8125rem] opacity-80">{question.topicName}</p> : null}
            </div>
          </div>
          {why ? <span className="mt-1.5 inline-block rounded-full bg-[#DCFCE7] px-2.5 py-1 text-xs font-bold text-[#14532D]">{WHY_LABEL[why]}</span> : null}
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
      </div>
    </div>
  );
}
