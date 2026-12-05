"use client";

import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Blocks } from "@/components/content/blocks";
import { SharedContextPanel } from "@/components/content/shared-context";
import { Button } from "@/components/ui/button";
import type { OptionKey } from "@/lib/content/types";
import { type QuizAttempt, saveQuiz } from "@/lib/quiz/client";
import { cn } from "@/lib/utils";

/** The timed paper. Answers are saved as the student goes, and sent for marking at the deadline. */
export function QuizRunner({ code, attempt, onDone }: { code: string; attempt: QuizAttempt; onDone: () => void }) {
  const [answers, setAnswers] = useState(attempt.answers);
  const [index, setIndex] = useState(0);
  const [sending, setSending] = useState(false);
  // The phone's clock may be wrong, so time left is measured against the server's.
  const [endsAt] = useState(() => Date.now() + (Date.parse(attempt.deadlineAt) - Date.parse(attempt.serverNow)));
  const [left, setLeft] = useState(() => Math.max(0, Math.round((endsAt - Date.now()) / 1000)));
  const latest = useRef(answers);
  const finished = useRef(false);

  const finish = useCallback(async () => {
    if (finished.current) return;
    finished.current = true;
    setSending(true);
    try {
      await saveQuiz(code, latest.current, true);
      onDone();
    } catch (err) {
      finished.current = false;
      setSending(false);
      toast.error(err instanceof Error ? err.message : "Couldn't send your answers. Try again.");
    }
  }, [code, onDone]);

  useEffect(() => {
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setLeft(seconds);
      // Retries every few seconds if the connection is down when time ends.
      if (seconds === 0 && Date.now() % 5000 < 1000) void finish();
    }, 1000);
    return () => clearInterval(timer);
  }, [endsAt, finish]);

  function choose(position: number, option: OptionKey) {
    const next = { ...latest.current, [position]: option };
    latest.current = next;
    setAnswers(next);
    // A failed save is not a problem: the next one, or the final send, carries every answer.
    void saveQuiz(code, next, false).catch(() => {});
  }

  const item = attempt.questions[index];
  const q = item.question;
  const answered = Object.keys(answers).length;
  const last = index === attempt.questions.length - 1;

  return (
    <div>
      <div className="sticky top-0 z-10 flex items-center justify-between bg-background py-3">
        <p className="text-sm font-semibold">
          Question {index + 1} of {attempt.questions.length}
        </p>
        <p role="timer" className={cn("font-display text-lg font-semibold tabular-nums", left <= 60 && "text-destructive")}>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </p>
      </div>

      {q.topicName ? <p className="mb-2 text-sm text-muted-foreground">{q.topicName}</p> : null}
      {q.context ? <SharedContextPanel key={q.context.id} context={q.context} /> : null}
      {q.instruction ? <Blocks blocks={q.instruction} className="mt-3 text-sm text-muted-foreground" /> : null}
      <Blocks blocks={q.stem} className="mt-3 text-lg" />

      <div role="radiogroup" aria-label="Choices" className="mt-4 space-y-2.5">
        {q.options.map((o) => {
          const picked = answers[item.position] === o.key;
          return (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={picked}
              disabled={sending || left === 0}
              onClick={() => choose(item.position, o.key)}
              className={cn(
                "grid w-full grid-cols-[1.75rem_1fr] items-center gap-3 rounded-2xl border-2 p-3 text-left",
                picked && "border-primary bg-primary/10",
              )}
            >
              <span className="font-display font-semibold">{o.key}</span>
              <Blocks blocks={o.blocks} enlarge={false} />
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex gap-2">
        <Button size="xl" variant="outline" className="flex-1" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          Back
        </Button>
        {last ? null : (
          <Button size="xl" className="flex-1" onClick={() => setIndex(index + 1)}>
            Next
          </Button>
        )}
      </div>

      <nav aria-label="All questions" className="mt-5 flex flex-wrap gap-1.5">
        {attempt.questions.map((x, i) => (
          <button
            key={x.position}
            type="button"
            aria-label={`Question ${i + 1}${answers[x.position] ? ", answered" : ""}`}
            aria-current={i === index}
            onClick={() => setIndex(i)}
            className={cn("size-9 rounded-lg border text-sm", answers[x.position] && "bg-primary/15", i === index && "border-2 border-primary")}
          >
            {i + 1}
          </button>
        ))}
      </nav>

      <Button
        size="xl"
        variant={last ? "default" : "outline"}
        className="mt-5 w-full"
        disabled={sending}
        onClick={() => {
          const missing = attempt.questions.length - answered;
          if (!missing || window.confirm(`${missing} unanswered. Submit anyway?`)) void finish();
        }}
      >
        {sending ? <Loader2 className="animate-spin" aria-label="Sending" /> : "Submit answers"}
      </Button>
    </div>
  );
}
