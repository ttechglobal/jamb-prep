"use client";

import { Check, X } from "lucide-react";
import { Blocks } from "@/components/content/blocks";
import type { OptionKey, PublicQuestion, QuestionReveal } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The pieces Shorts and a shared question have in common. */

export const CHUNKY = {
  gold: "border-b-[5px] border-[#D97706] bg-[#FBBF24] text-[#713F12]",
  green: "border-b-[5px] border-[#0F5C2C] bg-[#15803D] text-white",
  white: "border-b-[5px] border-[#C6D2CB] bg-white text-[#14532D]",
  quiet: "border-2 border-white/35 text-white",
} as const;

export const chunky = (kind: keyof typeof CHUNKY, className?: string) =>
  cn(
    "flex h-[3.375rem] w-full shrink-0 items-center justify-center rounded-2xl font-display text-lg font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] disabled:opacity-60",
    CHUNKY[kind],
    className,
  );

export function Options({
  question,
  picked,
  reveal,
  disabled,
  onPick,
}: {
  question: PublicQuestion;
  picked: OptionKey | null;
  reveal: QuestionReveal | null;
  disabled?: boolean;
  onPick: (key: OptionKey) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Answer options" className="space-y-2.5">
      {question.options.map((o) => {
        const right = reveal?.correctOption === o.key;
        const wrong = !!reveal && picked === o.key && !right;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={picked === o.key}
            aria-disabled={!!reveal || disabled}
            onClick={() => !reveal && !disabled && onPick(o.key)}
            className={cn(
              "flex min-h-[3.625rem] w-full items-center gap-3 rounded-[1.125rem] border-b-[5px] border-[#C6D2CB] bg-white px-3 py-2 text-left text-[1.0625rem] leading-snug font-semibold text-[#17231C]",
              "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24]",
              !reveal && picked === o.key && "bg-[#FEF3C7]",
              right && "animate-pop border-[3px] border-b-[6px] border-[#22C55E] bg-[#DCFCE7]",
              wrong && "animate-shake border-[3px] border-b-[6px] border-[#F87171] bg-[#FEE4E2]",
              reveal && !right && !wrong && "opacity-50",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "grid size-[2.125rem] shrink-0 place-items-center rounded-[0.6875rem] bg-[#E9EFEB] font-display",
                right && "bg-[#15803D] text-white",
                wrong && "bg-[#C2281C] text-white",
              )}
            >
              {right ? <Check className="size-4" strokeWidth={3} /> : wrong ? <X className="size-4" strokeWidth={3} /> : o.key}
            </span>
            <Blocks blocks={o.blocks} enlarge={false} className="flex-1" />
            {right ? <span className="sr-only">(correct answer)</span> : null}
            {wrong ? <span className="sr-only">(your answer, incorrect)</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/** A sheet that comes up from the bottom of the Shorts screen. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-end bg-black/50" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <button type="button" aria-label="Close" tabIndex={-1} className="min-h-12 flex-1" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className="flex max-h-[85%] min-h-0 flex-col rounded-t-[1.625rem] bg-[#F5F9F6] px-4 pt-3.5 pb-[max(1.125rem,env(safe-area-inset-bottom))] text-[#17231C]">
        <div className="flex shrink-0 items-center justify-between">
          <p className="font-display text-[1.375rem] font-semibold">{title}</p>
          <button type="button" autoFocus onClick={onClose} aria-label={`Close ${title}`} className="grid size-11 place-items-center rounded-[0.875rem] border-2 border-b-4 border-[#DAE3DD] bg-white">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="mt-3 min-h-0 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
