"use client";

import { useState } from "react";
import { CopyForWhatsApp, medal, PeriodStepper } from "@/components/admin/leaderboard";

export interface Board {
  span: "week" | "month";
  /** 0 is the week or month still running. */
  back: number;
  start: string;
  end: string;
  rows: { id: string; name: string; xp: number; place: number }[];
}

const fmt = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

const labelOf = (b: Board) => (b.span === "month" ? fmt(b.start, { month: "long", year: "numeric" }) : `${fmt(b.start, { day: "numeric", month: "short" })} to ${fmt(b.end, { day: "numeric", month: "short" })}`);

/** The announcement as pasted into a WhatsApp group or status. Asterisks are WhatsApp bold. */
function message(b: Board) {
  const open = b.back === 0;
  return [
    `*JAMB Prep: Top Students of the ${b.span === "week" ? "Week" : "Month"}*`,
    open ? `${labelOf(b)} (so far)` : labelOf(b),
    "",
    ...b.rows.map((r) => `${medal(r.place)} ${r.name}: ${r.xp.toLocaleString("en-NG")} XP`),
    "",
    open ? "There is still time to climb. Practise today!" : "Well done! Keep practising and get your name on the next list.",
  ].join("\n");
}

/** The students with the most XP, ready to share. It opens on last week, the one that is finished. */
export function TopStudents({ boards }: { boards: Board[] }) {
  const [span, setSpan] = useState<Board["span"]>("week");
  const [back, setBack] = useState({ week: 1, month: 0 });
  const list = boards.filter((b) => b.span === span);
  const board = list.find((b) => b.back === back[span]) ?? list[0];
  if (!board) return null;

  return (
    <section className="game-card p-4" aria-labelledby="top-students-t">
      <h2 id="top-students-t" className="text-lg font-semibold leading-tight">
        Top students
      </h2>
      <div className="mt-2 grid grid-cols-2 rounded-xl bg-muted p-1" role="group" aria-label="Week or month">
        {(["week", "month"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === span}
            onClick={() => setSpan(s)}
            className="h-9 rounded-lg text-sm font-semibold text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm"
          >
            {s === "week" ? "Weekly" : "Monthly"}
          </button>
        ))}
      </div>
      <PeriodStepper span={span} label={labelOf(board)} back={board.back} canGoBack={board.back < list.length - 1} onBack={(n) => setBack((b) => ({ ...b, [span]: n }))} />

      {board.rows.length ? (
        <ol className="mt-3 divide-y text-sm">
          {board.rows.map((r) => (
            <li key={r.id} className="flex items-baseline gap-2 py-1.5">
              <span className="w-5 shrink-0 font-display font-semibold text-muted-foreground">{r.place}</span>
              <span className="min-w-0 flex-1 font-medium">{r.name}</span>
              <span className="font-semibold">{r.xp.toLocaleString("en-NG")} XP</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Nobody earned XP in this {span}.</p>
      )}

      <CopyForWhatsApp text={message(board)} disabled={!board.rows.length} />
      <p className="mt-2 text-xs text-muted-foreground">First name and last initial, as on the leaderboard in the app.</p>
    </section>
  );
}
