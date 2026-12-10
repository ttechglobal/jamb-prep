import { Blocks } from "@/components/content/blocks";
import type { Block, OptionKey, QuestionOption } from "@/lib/content/types";
import { cn } from "@/lib/utils";

export interface AdminQuestion {
  id: string;
  subject: string;
  topic: string | null;
  year: number | null;
  instruction: Block[] | null;
  context: Block[] | null;
  stem: Block[];
  options: QuestionOption[];
  correct: OptionKey | null;
  /** How many students chose each option. */
  picked: Partial<Record<OptionKey, number>>;
}

/** A question with its keyed answer and what students chose, to judge whether the key is right. */
export function QuestionCard({ q, summary, children }: { q: AdminQuestion; summary: string; children?: React.ReactNode }) {
  return (
    <details className="rounded-2xl border-2 p-3">
      <summary className="cursor-pointer text-sm font-semibold">
        {q.subject}
        {q.topic ? ` · ${q.topic}` : ""}
        {q.year ? ` · ${q.year}` : ""}
        <span className="block font-normal text-muted-foreground">{summary}</span>
      </summary>
      <div className="mt-3 space-y-2 text-sm">
        {q.instruction?.length ? <Blocks blocks={q.instruction} className="text-muted-foreground" /> : null}
        {q.context?.length ? <Blocks blocks={q.context} className="rounded-xl bg-muted p-3" /> : null}
        <Blocks blocks={q.stem} className="font-medium" />
        <ul className="space-y-1.5">
          {q.options.map((o) => (
            <li key={o.key} className={cn("flex gap-2 rounded-xl border-2 p-2", o.key === q.correct && "border-primary bg-secondary")}>
              <b>{o.key}.</b>
              <div className="min-w-0 flex-1">
                <Blocks blocks={o.blocks} />
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">
                {o.key === q.correct ? "keyed answer · " : ""}
                {q.picked[o.key] ?? 0} chose
              </span>
            </li>
          ))}
        </ul>
        {children}
      </div>
    </details>
  );
}
