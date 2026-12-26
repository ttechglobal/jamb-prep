"use client";

import { useEffect, useRef, useState } from "react";
import { useExamWatch } from "@/components/quiz/use-exam-watch";
import { type SessionHost, SessionRunner } from "@/components/session/session-runner";
import type { OptionKey } from "@/lib/content/types";
import { SessionClosedError } from "@/lib/data";
import { type QuizAttempt, type QuizInfo, saveQuiz } from "@/lib/quiz/client";
import { toPublicQuestion } from "@/lib/quiz/session";
import type { PracticeSession } from "@/lib/types";

/** The timed paper, on the same screen the app uses for practice and mocks. */
export function QuizRunner({ info, attempt, leaveHref, onDone }: { info: QuizInfo; attempt: QuizAttempt; leaveHref: string; onDone: () => void }) {
  const sitting = info.kind === "weekly" ? attempt.subjectIds[0] : null;
  // The phone's clock may be wrong, so time left is measured against the server's.
  const [endsAt] = useState(() => Date.now() + (Date.parse(attempt.deadlineAt) - Date.parse(attempt.serverNow)));
  const [session] = useState<PracticeSession>(() => ({
    id: info.code,
    config: { mode: info.kind === "mock" ? "mock" : "timed", subjectIds: attempt.subjectIds, count: attempt.questions.length, feedback: "end" },
    status: "in_progress",
    startedAt: attempt.serverNow,
    deadlineAt: new Date(endsAt).toISOString(),
    questions: attempt.questions.map((x, i) => ({ position: i + 1, question: toPublicQuestion(x.position, x.question) })),
    answers: attempt.answers,
    reveals: {},
  }));
  // Every save carries the whole paper, so one that fails is made good by the next.
  const answers = useRef<Record<string, OptionKey>>({ ...attempt.answers });

  // A monthly mock counts the times it is left and has copying off. A community quiz does not.
  const left = useExamWatch(info.code, !!info.openToAll);

  // A monthly mock can be left and continued, and its clock stops while it is not running. The page checks in
  // each minute; after the device has slept or frozen the page, it reloads to pick up the time really left.
  const seen = useRef<number | null>(null);
  const slept = () => navigator.onLine && seen.current !== null && Date.now() - seen.current > 90_000;

  useEffect(() => {
    if (!info.openToAll) return;
    seen.current = Date.now();
    const beat = () => {
      if (slept()) return window.location.reload();
      seen.current = Date.now();
      saveQuiz(info.code, answers.current, false, sitting).catch(() => {});
    };
    const woke = () => {
      if (document.visibilityState === "visible" && slept()) window.location.reload();
    };
    const timer = setInterval(beat, 60_000);
    document.addEventListener("visibilitychange", woke);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", woke);
    };
  }, [info.code, info.openToAll, sitting]);

  const host: SessionHost = {
    title: info.openToAll ? "JAMB Prep mock" : info.kind === "mock" ? "Community mock" : "Community quiz",
    subtitle: left ? `Left ${left} ${left === 1 ? "time" : "times"}` : info.title,
    leaveHref,
    async save(questionId, option) {
      answers.current[questionId] = option;
      if ((await saveQuiz(info.code, answers.current, false, sitting)).submitted) throw new SessionClosedError();
    },
    async submit() {
      // The clock on screen ran on while the device slept. Fetch the real one before handing anything in.
      if (info.openToAll && slept() && Date.now() >= endsAt) {
        window.location.reload();
        await new Promise(() => {});
      }
      for (;;) {
        try {
          await saveQuiz(info.code, answers.current, true, sitting);
          break;
        } catch (err) {
          // Before the deadline the student can press Submit again. After it, keep trying for them.
          if (Date.now() < endsAt) throw err;
          await new Promise((resolve) => setTimeout(resolve, 5000));
        }
      }
      onDone();
    },
  };

  return <SessionRunner initial={session} host={host} />;
}
