"use client";

import { useEffect, useState } from "react";
import { Timer, X } from "lucide-react";
import { useStudyTimer } from "@/lib/study/session";
import { cn } from "@/lib/utils";

/** The lengths offered. The student's usual one is not forced; they pick each time they are asked. */
const CHOICES = [10, 15, 25, 50] as const;
const ASKED = "jp:study-asked";

/**
 * A quiet way to set a study time. It appears once per visit when a student begins practising or reading with no
 * timer running: a slim bar under the top of the screen with four lengths. Picking one starts the study timer;
 * the cross, or ignoring it for a few seconds, puts it away without asking again until the next visit.
 */
export function StudyTimePrompt({ className }: { className?: string }) {
  const t = useStudyTimer();
  const [show, setShow] = useState(false);

  // The "asked already" flag lives in the browser, so it is read after the first render.
  useEffect(() => {
    if (!t.ready || t.phase !== "idle") return;
    let asked = false;
    try {
      asked = sessionStorage.getItem(ASKED) === "1";
    } catch {}
    if (asked) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- needs the saved flag, which only exists in the browser
    setShow(true);
    try {
      sessionStorage.setItem(ASKED, "1");
    } catch {}
    const id = setTimeout(() => setShow(false), 15_000);
    return () => clearTimeout(id);
  }, [t.ready, t.phase]);

  if (!show || t.phase !== "idle") return null;

  return (
    <div
      role="region"
      aria-label="Set your study time"
      className={cn(
        "fixed top-[max(4.25rem,calc(env(safe-area-inset-top)+3.5rem))] left-1/2 z-40 flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 items-center gap-2 rounded-2xl border-2 border-b-4 bg-card p-2 pl-3 shadow-sm",
        className,
      )}
    >
      <Timer className="size-4 shrink-0 text-primary" aria-hidden />
      <p className="min-w-0 flex-1 font-display text-sm leading-tight font-semibold">Set your study time</p>
      <div className="flex gap-1">
        {CHOICES.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              t.startWith(m);
              setShow(false);
            }}
            aria-label={`Study for ${m} minutes`}
            className="h-9 min-w-10 rounded-xl bg-secondary px-2 font-display text-sm font-semibold text-secondary-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
          >
            {m}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setShow(false)}
        aria-label="Not now"
        className="grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
