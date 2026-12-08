import type { NovelQuestion } from "@/lib/novel";
import { cn } from "@/lib/utils";

/** The four answers. With `reveal`, the right and wrong ones are coloured and the choice is locked. */
export function Options({ question, picked, reveal, onPick }: { question: NovelQuestion; picked: number | undefined; reveal: boolean; onPick: (i: number) => void }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {question.options.map((o, i) => {
        const state = reveal ? (i === question.answer ? "right" : i === picked ? "wrong" : "none") : i === picked ? "chosen" : "none";
        return (
          <li key={o}>
            <button
              type="button"
              disabled={reveal}
              aria-pressed={picked === i}
              onClick={() => onPick(i)}
              className={cn(
                "flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-b-[5px] px-3 py-2 text-left font-semibold transition-colors disabled:cursor-default",
                state === "none" && "bg-card enabled:hover:bg-muted",
                state === "chosen" && "border-[#1D4ED8] bg-[#DBEAFE] text-[#1E3A8A]",
                state === "right" && "border-primary bg-success-soft",
                state === "wrong" && "border-destructive bg-danger-soft",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-xl font-display",
                  state === "right" ? "bg-primary text-primary-foreground" : state === "wrong" ? "bg-destructive text-white" : state === "chosen" ? "bg-[#1D4ED8] text-white" : "bg-muted",
                )}
              >
                {String.fromCharCode(65 + i)}
              </span>
              <span className="min-w-0 flex-1 leading-snug">{o}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
