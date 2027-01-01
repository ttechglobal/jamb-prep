"use client";

import { Bookmark, ChevronsUpDown, Flag, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { Blocks } from "@/components/content/blocks";
import { SubjectIcon } from "@/components/game/game-ui";
import { Options, chunky } from "@/components/shorts/parts";
import { SUBJECTS } from "@/lib/catalog";
import { liftExcerpt } from "@/lib/content/excerpt";
import { MASCOT, WHY_LABEL, type Why } from "@/lib/shorts/client";
import { splitLead } from "@/lib/shorts/lead";
import type { OptionKey, PublicQuestion, QuestionReveal } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface Answered {
  /** Null when skipped. */
  picked: OptionKey | null;
  reveal: QuestionReveal;
}

function Action({ label, onClick, dim, children }: { label: string; onClick: () => void; dim?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cn("flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[0.875rem] border-b-4 border-black/25 bg-white/15 font-display text-xs font-semibold", dim && "opacity-50")}>
      <span aria-hidden>{children}</span>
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
  onChangeSubject,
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
  onChangeSubject: () => void;
}) {
  const subject = SUBJECTS.find((s) => s.id === question.subjectId)?.shortName;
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
        <div className="flex items-center gap-2.5">
          <SubjectIcon id={question.subjectId} className="size-9 rounded-xl" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="font-display text-base font-semibold">{subject}</p>
            {question.topicName ? <p className="truncate text-xs opacity-80">{question.topicName}</p> : null}
          </div>
          <button type="button" onClick={onChangeSubject} className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 font-display text-xs font-semibold">
            <ChevronsUpDown className="size-3.5" aria-hidden /> Change subject
          </button>
        </div>
        {why ? <span className="inline-block rounded-full bg-[#DCFCE7] px-2.5 py-1 text-xs font-bold text-[#14532D]">{WHY_LABEL[why]}</span> : null}

        {answer ? (
          <div className="flex items-end justify-between gap-3">
            <p role="status" className={cn("font-display text-[1.875rem] leading-none font-semibold", right ? "text-[#FBBF24]" : skipped ? "text-white" : "text-[#FCA5A5]")}>
              {right ? "Yes! You got it" : skipped ? "Here's the answer" : "Not quite"}
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={right ? MASCOT.cheering : MASCOT.thinking} alt="" className="-mt-6 w-16 shrink-0" />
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

      <div className="shrink-0 space-y-2.5 px-4 pt-1 pb-[max(1.125rem,env(safe-area-inset-bottom))]">
        <div className="flex gap-1.5">
          <Action label="Explain" dim={!answer} onClick={() => (answer ? onExplain() : toast("Answer it first, or skip to see the answer."))}>
            <MessageCircle className="size-[1.125rem]" />
          </Action>
          <Action label={saved ? "Saved" : "Save"} onClick={onSave}>
            <Bookmark className={cn("size-[1.125rem]", saved && "fill-white")} />
          </Action>
          <Action label="Share" onClick={onShare}>
            <Send className="size-[1.125rem]" />
          </Action>
          <Action label="Report" onClick={onReport}>
            <Flag className="size-[1.125rem]" />
          </Action>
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
