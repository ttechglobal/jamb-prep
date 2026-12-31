"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { CopyButton } from "@/components/quiz/invite";
import { buttonVariants } from "@/components/ui/button";
import { type LeaderRow, type QuizInfo, quizInfo, quizLeaderboard } from "@/lib/quiz/client";
import { activeQuiz } from "@/lib/quiz/week";
import { cn } from "@/lib/utils";

type Loaded = { code: string; origin: string; active: boolean; info: QuizInfo | null; board: LeaderRow[]; error: string };

/**
 * One quiz's link and message to copy, and how it is going. Without a code it shows whichever quiz is active
 * today, under the one link that always leads there.
 */
export function QuizLinks({ code }: { code?: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const today = activeQuiz()?.code;
      const wanted = code ?? today;
      if (!wanted) return;
      const base = { code: wanted, origin: window.location.origin, active: wanted === today };
      try {
        const [info, board] = await Promise.all([quizInfo(wanted), quizLeaderboard(wanted, null)]);
        if (!cancelled) setLoaded({ ...base, info, board, error: "" });
      } catch (err) {
        if (!cancelled) setLoaded({ ...base, info: null, board: [], error: err instanceof Error ? err.message : "Couldn't load the quiz." });
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [code]);

  if (!loaded) return <div className="game-card mt-4 h-40 animate-pulse" aria-busy="true" />;

  const { info, board } = loaded;
  const link = `${loaded.origin}${code ? `/quiz/${loaded.code}` : "/quiz"}`;
  const when = (iso: string) => new Date(iso).toLocaleString("en-NG", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });
  const status = !info ? loaded.error : info.state === "open" ? `Open until ${when(info.late && info.until ? info.until : info.closesAt)}` : info.state === "upcoming" ? `Opens ${when(info.opensAt)}` : `Closed ${when(info.closesAt)}`;
  const message = [
    `*${info?.title ?? "300+ Community quiz"}*`,
    info?.state === "upcoming" ? `Opens ${when(info.opensAt)}.` : "The quiz is open. Take it and invite a friend.",
    "",
    link,
  ].join("\n");

  return (
    <section className="game-card mt-4 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-xl font-semibold">{code ? "This quiz" : "Active quiz"}: {info?.title ?? loaded.code}</h2>
        <p className="text-sm font-medium text-primary">
          {status}
          {info ? ` · ${info.entrants} joined` : ""}
        </p>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {code ? "This link always opens this quiz." : "This one link always opens the active quiz, so you can reuse it every week."}
      </p>
      <p className="mt-3 select-all break-all rounded-xl bg-muted p-3 font-mono text-sm">{link}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <CopyButton text={link} label="Copy link" variant="default" />
        <CopyButton text={message} label="Copy message" />
        <a href={link} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
          <ExternalLink aria-hidden />
          Open
        </a>
      </div>
      {board.length ? (
        <>
          <h3 className="mt-4 font-semibold">Top scores</h3>
          <ol className="divide-y">
            {board.slice(0, 10).map((r, i) => (
              <li key={i} className="flex justify-between gap-3 py-1.5 text-sm">
                <span className="min-w-0 truncate">{r.rank}. {r.name}</span>
                <span className="tabular-nums">{r.correct}/{r.total}</span>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </section>
  );
}
