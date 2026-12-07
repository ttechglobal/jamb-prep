"use client";

import Link from "next/link";
import { Check, Clock, ListChecks, Loader2, Users } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { SubjectIcon } from "@/components/game/game-ui";
import { CommunityInvite, ShareQuiz } from "@/components/quiz/invite";
import { JoinQuizForm } from "@/components/quiz/join-form";
import { QuizGate } from "@/components/quiz/quiz-gate";
import { QuizResultView } from "@/components/quiz/quiz-result";
import { QuizRunner } from "@/components/quiz/quiz-runner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppState } from "@/lib/app-state";
import { type LeaderRow, type QuizAccess, type QuizAttempt, type QuizInfo, type QuizResult, cleanQuizCode, quizAccess, quizInfo, quizLeaderboard, quizResult, startQuiz } from "@/lib/quiz/client";
import { activeQuiz, topicFor } from "@/lib/quiz/week";
import { cn } from "@/lib/utils";

type Screen =
  | { at: "loading" }
  | { at: "error"; message: string }
  | { at: "join"; info: QuizInfo }
  | { at: "gate"; info: QuizInfo; access: Exclude<QuizAccess, "ok"> }
  | { at: "running"; info: QuizInfo; attempt: QuizAttempt }
  | { at: "result"; info: QuizInfo; result: QuizResult; board: LeaderRow[] };

export function QuizPage() {
  const code = cleanQuizCode(useParams<{ code: string }>().code);
  const { hydrated, profile } = useAppState();
  const [screen, setScreen] = useState<Screen>({ at: "loading" });

  const load = useCallback(async () => {
    try {
      const info = await quizInfo(code);
      if (info.mine === "done") {
        const [result, board] = await Promise.all([quizResult(code), quizLeaderboard(code)]);
        if (result) return setScreen({ at: "result", info, result, board });
      }
      // Someone returning mid-quiz goes straight back to their paper. Name and subjects are already saved.
      if (info.mine === "running") return setScreen({ at: "running", info, attempt: await startQuiz(code, "", []) });
      // A closed quiz has nothing to unlock.
      const access = info.state === "closed" ? "ok" : await quizAccess(code);
      if (access !== "ok") return setScreen({ at: "gate", info, access });
      setScreen({ at: "join", info });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Couldn't open the quiz.";
      // This week's quiz may not be published yet. That is not a wrong code.
      const waiting = code === activeQuiz()?.code && message.startsWith("No quiz has that code");
      setScreen({ at: "error", message: waiting ? "This week's quiz isn't ready yet. Check back soon." : message });
    }
  }, [code]);

  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [hydrated, load]);

  // The paper and the result take the whole screen, as they do in the app.
  if (screen.at === "running") return <QuizRunner info={screen.info} attempt={screen.attempt} onDone={() => void load()} />;
  if (screen.at === "result") return <QuizResultView info={screen.info} result={screen.result} board={screen.board} onRefresh={() => void load()} />;

  if (screen.at === "gate") return <QuizGate code={code} info={screen.info} access={screen.access} />;

  return (
    <div className="mx-auto min-h-dvh w-full max-w-xl px-4 pb-10 pt-6">
      <Logo />
      <main className="mt-6 space-y-3">
        {screen.at === "loading" ? <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" aria-label="Loading" /> : null}
        {screen.at === "error" ? (
          <div className="game-card space-y-4 p-6">
            <h1 className="text-xl font-semibold">{screen.message}</h1>
            <JoinQuizForm />
          </div>
        ) : null}
        {screen.at === "join" ? (
          <Join info={screen.info} defaultName={profile?.displayName ?? ""} mine={profile?.subjectIds ?? []} onStart={(attempt) => setScreen({ at: "running", info: screen.info, attempt })} />
        ) : null}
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
  const when = (iso: string) => new Date(iso).toLocaleString("en-NG", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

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
    <>
      <header className="rounded-3xl bg-brand-deep p-5 text-white">
        <p className="font-display text-sm font-semibold text-white/75">{info.kind === "mock" ? "Community mock" : "Community quiz"}</p>
        <h1 className="mt-0.5 text-2xl font-semibold text-balance">{info.title}</h1>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/85">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-4" aria-hidden />
            {info.state === "upcoming" ? `Opens ${when(info.opensAt)}` : info.state === "closed" ? "Closed" : `Open until ${when(info.closesAt)}`}
          </span>
          {info.entrants ? (
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-4" aria-hidden />
              {info.entrants} joined
            </span>
          ) : null}
        </p>
      </header>

      {info.state === "open" ? (
        <div className="game-card space-y-4 p-4">
          <div>
            <label htmlFor="quiz-name" className="mb-1.5 block text-sm font-semibold">Your name</label>
            <Input id="quiz-name" placeholder="As friends will see it" maxLength={30} className="h-12 text-base" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{info.subjects.length === 1 ? "Subject" : `Choose up to ${info.maxSubjects} subjects`}</legend>
            <div className="space-y-2.5">
              {info.subjects.map((s) => {
                const on = picked.includes(s.id);
                const topic = info.week && info.kind === "weekly" ? topicFor(info.week, s.id) : null;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={on}
                    disabled={!on && picked.length >= info.maxSubjects}
                    onClick={() => setPicked(on ? picked.filter((p) => p !== s.id) : [...picked, s.id])}
                    className={cn(
                      "flex min-h-15 w-full items-center gap-3 rounded-2xl border-2 border-b-[5px] bg-card px-3 py-2.5 text-left transition disabled:opacity-40",
                      on && "border-primary bg-secondary",
                    )}
                  >
                    <SubjectIcon id={s.id} className="size-10" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-tight">{s.name}</span>
                      <span className="block text-sm text-muted-foreground">
                        {topic ? `${topic} · ` : ""}
                        {s.questions} questions
                      </span>
                    </span>
                    <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-full border-2", on && "border-primary bg-primary text-primary-foreground")}>
                      {on ? <Check className="size-3.5" strokeWidth={3.5} /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <p className="flex gap-2 text-sm text-muted-foreground">
            <ListChecks className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {questions ? `${questions} questions in ${Math.ceil((questions * info.secondsPerQuestion) / 60)} minutes. ` : ""}You get one attempt, and the timer does not pause.
            </span>
          </p>
          <Button size="xl" className="w-full" disabled={busy || !picked.length || name.trim().length < 2} onClick={start}>
            {busy ? <Loader2 className="animate-spin" aria-label="Starting" /> : "Start quiz"}
          </Button>
        </div>
      ) : (
        <>
          <Link href="/quiz" className={buttonVariants({ size: "xl", className: "w-full" })}>
            Go to this week&apos;s quiz
          </Link>
          {info.state === "upcoming" ? <ShareQuiz message={`${info.title} opens ${when(info.opensAt)}. Join me:`} link={`${window.location.origin}/quiz/${info.code}`} /> : null}
          <CommunityInvite />
        </>
      )}
    </>
  );
}
