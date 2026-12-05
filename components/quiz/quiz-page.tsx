"use client";

import { Loader2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { JoinQuizForm } from "@/components/quiz/join-form";
import { QuizResultView } from "@/components/quiz/quiz-result";
import { QuizRunner } from "@/components/quiz/quiz-runner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppState } from "@/lib/app-state";
import { type LeaderRow, type QuizAttempt, type QuizInfo, type QuizResult, cleanQuizCode, quizInfo, quizLeaderboard, quizResult, startQuiz } from "@/lib/quiz/client";
import { thisWeek, topicFor, weekCode } from "@/lib/quiz/week";
import { cn } from "@/lib/utils";

type Screen =
  | { at: "loading" }
  | { at: "error"; message: string }
  | { at: "join"; info: QuizInfo }
  | { at: "running"; attempt: QuizAttempt }
  | { at: "result"; result: QuizResult; board: LeaderRow[] };

export function QuizPage() {
  const code = cleanQuizCode(useParams<{ code: string }>().code);
  const { hydrated, profile } = useAppState();
  const [screen, setScreen] = useState<Screen>({ at: "loading" });

  const load = useCallback(async () => {
    try {
      const info = await quizInfo(code);
      if (info.mine === "done") {
        const [result, board] = await Promise.all([quizResult(code), quizLeaderboard(code)]);
        if (result) return setScreen({ at: "result", result, board });
      }
      // Someone returning mid-quiz goes straight back to their paper. Name and subjects are already saved.
      if (info.mine === "running") return setScreen({ at: "running", attempt: await startQuiz(code, "", []) });
      setScreen({ at: "join", info });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Couldn't open the quiz.";
      const week = thisWeek();
      // This week's quiz may not be published yet. That is not a wrong code.
      const waiting = week && code === weekCode(week.week) && message.startsWith("No quiz has that code");
      setScreen({ at: "error", message: waiting ? "This week's quiz isn't ready yet. Check back soon." : message });
    }
  }, [code]);

  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [hydrated, load]);

  return (
    <div className="mx-auto min-h-dvh w-full max-w-xl px-4 py-6">
      <Logo />
      <main className="mt-6">
        {screen.at === "loading" ? <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" aria-label="Loading" /> : null}
        {screen.at === "error" ? (
          <div className="game-card space-y-4 p-6">
            <h1 className="text-xl font-semibold">{screen.message}</h1>
            <JoinQuizForm />
          </div>
        ) : null}
        {screen.at === "join" ? <Join info={screen.info} defaultName={profile?.displayName ?? ""} mine={profile?.subjectIds ?? []} onStart={(attempt) => setScreen({ at: "running", attempt })} /> : null}
        {screen.at === "running" ? <QuizRunner code={code} attempt={screen.attempt} onDone={() => void load()} /> : null}
        {screen.at === "result" ? <QuizResultView result={screen.result} board={screen.board} onRefresh={() => void load()} /> : null}
      </main>
    </div>
  );
}

function Join({ info, defaultName, mine, onStart }: { info: QuizInfo; defaultName: string; mine: string[]; onStart: (a: QuizAttempt) => void }) {
  const [name, setName] = useState(defaultName);
  // Use of English is for everyone, so it starts chosen, with the student's own subjects after it.
  const [picked, setPicked] = useState(() =>
    info.subjects
      .filter((s) => s.id === "english" || mine.includes(s.id))
      .sort((a, b) => Number(b.id === "english") - Number(a.id === "english"))
      .slice(0, info.maxSubjects)
      .map((s) => s.id),
  );
  const [busy, setBusy] = useState(false);
  const questions = info.subjects.filter((s) => picked.includes(s.id)).reduce((n, s) => n + s.questions, 0);
  const when = (iso: string) => new Date(iso).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });

  async function start() {
    setBusy(true);
    try {
      onStart(await startQuiz(info.code, name, picked));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't start. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="game-card space-y-4 p-6">
      <div>
        <p className="text-sm font-semibold text-primary">{info.kind === "mock" ? "Community mock" : "Community quiz"}</p>
        <h1 className="text-2xl font-semibold">{info.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {info.state === "upcoming" ? `Opens ${when(info.opensAt)}` : info.state === "closed" ? "This quiz has closed." : `Open until ${when(info.closesAt)}. ${info.entrants} joined.`}
        </p>
      </div>
      {info.state === "open" ? (
        <>
          <Input aria-label="Your name" placeholder="Your name" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Choose up to {info.maxSubjects} subjects</legend>
            <div className="space-y-2">
              {info.subjects.map((s) => {
                const on = picked.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={on}
                    disabled={!on && picked.length >= info.maxSubjects}
                    onClick={() => setPicked(on ? picked.filter((p) => p !== s.id) : [...picked, s.id])}
                    className={cn("block w-full rounded-2xl border-2 px-3 py-2 text-left disabled:opacity-40", on && "border-primary bg-primary/10")}
                  >
                    <span className="flex justify-between gap-2 font-semibold">
                      <span>{s.name}</span>
                      <span className="text-sm font-normal text-muted-foreground">{s.questions} questions</span>
                    </span>
                    {info.week && info.kind === "weekly" && topicFor(info.week, s.id) ? <span className="block text-sm">{topicFor(info.week, s.id)}</span> : null}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <p className="text-sm text-muted-foreground">
            {questions ? `${questions} questions, ${Math.ceil((questions * info.secondsPerQuestion) / 60)} minutes. ` : ""}You get one attempt, and the timer does not pause.
          </p>
          <Button size="xl" className="w-full" disabled={busy || !picked.length || name.trim().length < 2} onClick={start}>
            {busy ? <Loader2 className="animate-spin" aria-label="Starting" /> : "Start"}
          </Button>
        </>
      ) : null}
    </div>
  );
}
