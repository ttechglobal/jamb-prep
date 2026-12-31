import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

/** One number, what it means, and how it was in the period before. While a day is `running` it can only be ahead, never "down". */
export function StatCard({ label, value, note, before, beforeLabel, running }: { label: string; value: number | string; note?: string; before?: number | null; beforeLabel?: string; running?: boolean }) {
  const diff = typeof value === "number" && typeof before === "number" ? value - before : null;
  const Arrow = diff === null || diff === 0 ? Minus : diff > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="game-card p-3">
      <p className="text-sm font-semibold leading-tight text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-3xl font-semibold leading-none tabular-nums">{value}</p>
      {note ? <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{note}</p> : null}
      {diff !== null ? (
        <p className={cn("mt-1.5 flex items-center gap-1 text-xs font-semibold", diff > 0 ? "text-success" : "text-muted-foreground")}>
          {running && diff <= 0 ? null : <Arrow className="size-3.5 shrink-0" aria-hidden />}
          {beforeLabel}: {before}
        </p>
      ) : null}
    </div>
  );
}

export const share = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export interface Bar {
  label: string;
  value: number;
  /** Under the number, such as "58% carry on". */
  note?: string;
  strong?: boolean;
}

/** Numbers side by side as bars. `of` is the full width: the largest when left out, 100 for percentages. */
export function Bars({ rows, of, unit = "" }: { rows: Bar[]; of?: number; unit?: string }) {
  const full = of ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="mt-3 space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_6rem] items-center gap-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_6rem]">
          <span className="text-sm font-semibold leading-tight">{r.label}</span>
          <span aria-hidden className="h-3.5 rounded-full bg-muted">
            <span className="block h-3.5 rounded-full bg-primary" style={{ width: `${r.value > 0 ? Math.max(2, Math.min(100, (r.value / full) * 100)) : 0}%` }} />
          </span>
          <span className="text-right leading-tight">
            <span className="font-display text-lg font-semibold tabular-nums">
              {r.value}
              {unit}
            </span>
            {r.note ? <span className={cn("block text-xs", r.strong ? "font-bold text-gold-ink" : "text-muted-foreground")}>{r.note}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Steps people go through, each with the share that carried on from the one before. The worst drop stands out. A step people can also reach another way shows no share. */
export function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const carry = steps.map((s, i) => (i && steps[i - 1].value ? share(s.value, steps[i - 1].value) : null));
  const worst = carry.reduce<number>((w, c, i) => (c !== null && c < 100 && (w < 0 || c < carry[w]!) ? i : w), -1);
  return <Bars rows={steps.map((s, i) => ({ ...s, note: carry[i] === null || carry[i]! > 100 ? undefined : `${carry[i]}% carry on`, strong: i === worst }))} />;
}
