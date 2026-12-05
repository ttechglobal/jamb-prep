"use client";

import { Check, ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const MEDALS = ["🥇", "🥈", "🥉"];

export const medal = (place: number) => MEDALS[place - 1] ?? `${place}.`;

const step = "grid size-9 place-items-center rounded-lg border-2 hover:bg-muted disabled:opacity-40";

/** The arrows that move a board back and forward through weeks or months. */
export function PeriodStepper({ span, label, back, canGoBack, onBack }: { span: "week" | "month"; label: string; back: number; canGoBack: boolean; onBack: (back: number) => void }) {
  return (
    <div className="mt-2 flex items-center gap-2">
      <button type="button" className={step} disabled={!canGoBack} onClick={() => onBack(back + 1)} aria-label={`Earlier ${span}`}>
        <ChevronLeft className="size-4" aria-hidden />
      </button>
      <p className="flex-1 text-center text-sm font-medium">
        {label}
        {back === 0 ? <span className="block text-xs text-muted-foreground">so far</span> : null}
      </p>
      <button type="button" className={step} disabled={back === 0} onClick={() => onBack(back - 1)} aria-label={`Later ${span}`}>
        <ChevronRight className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export function CopyForWhatsApp({ text, disabled }: { text: string; disabled: boolean }) {
  const [copied, setCopied] = useState<string | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
    } catch {
      toast.error("Couldn't copy. Select the names and copy them by hand.");
    }
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={copy}
      className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground disabled:opacity-50"
    >
      {copied === text ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {copied === text ? "Copied" : "Copy for WhatsApp"}
    </button>
  );
}
