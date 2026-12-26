"use client";

import Link from "next/link";
import { ArrowLeft, Check, ChevronRight, Clock, ListChecks, Loader2, Users } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { SubjectIcon } from "@/components/game/game-ui";
import { CommunityInvite, ShareQuiz } from "@/components/quiz/invite";
import { JoinQuizForm } from "@/components/quiz/join-form";
import { MockRules } from "@/components/quiz/mock-rules";
import { QuizGate } from "@/components/quiz/quiz-gate";
import { QuizResultView } from "@/components/quiz/quiz-result";
import { QuizRunner } from "@/components/quiz/quiz-runner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppState } from "@/lib/app-state";
import { type LeaderRow, type QuizAccess, type QuizAttempt, type QuizInfo, type QuizResult, cleanQuizCode, quizAccess, quizInfo, quizLeaderboard, quizResult, setQuizCourse, startQuiz } from "@/lib/quiz/client";
import { cleanReferralCode, saveReferral, savedReferral } from "@/lib/referral/client";
import { activeQuiz, topicFor } from "@/lib/quiz/week";
import { cn } from "@/lib/utils";

type Base = "/quiz" | "/community";

type Screen =
  | { at: "loading" }
  | { at: "error"; message: string }
  | { at: "join"; info: QuizInfo }
  | { at: "gate"; info: QuizInfo; access: Exclude<QuizAccess, "ok"> }
  | { at: "running"; info: QuizInfo; attempt: QuizAttempt }
  | { at: "result"; info: QuizInfo; result: QuizResult; board: LeaderRow[] };

/** The subjects a student is offered: their own, and Use of English. A visitor with none sees them all. */
function offered(info: QuizInfo, mine: string[]) {
  const own = info.subjects.filter((s) => mine.includes(s.id) || (mine.length > 0 && s.id === "english"));
  return own.length ? own : info.subjects;
}

/**
 * A quiz or mock. `inApp` keeps it inside the app's frame, for students who opened it from the app; a shared link
 * gets the plain page. The paper and the answer review take the whole screen either way.
 */
export function QuizPage({ inApp = false }: { inApp?: boolean }) {
  const code = cleanQuizCode(useParams<{ code: string }>().code);
  const base: Base = inApp ? "/community" : "/quiz";
  const { hydrated, profile } = useAppState();
  const [screen, setScreen] = useState<Screen>({ at: "loading" });

  // A friend's shared mock link carries their invite code. It is kept for when this visitor signs up.
  useEffect(() => {
    const ref = cleanReferralCode(new URLSearchParams(window.location.search).get("ref"));
    if (ref && !savedReferral()) saveReferral(ref);
  }, []);

  // `show` is the subject whose result is wanted.
  const load = useCallback(
    async (show?: string) => {
      try {
        const info = await quizInfo(code);
        const weekly = info.kind === "weekly";
        const taken = Object.entries(info.taken ?? {});
        // Someone returning mid-quiz goes straight back to their paper. Name and subjects are already saved.
        if (info.mine === "running") return setScreen({ at: "running", info, attempt: await startQuiz(code, "", []) });

        const done = taken.filter(([, state]) => state === "done").map(([id]) => id);
        // A mock has one result. A weekly quiz shows the one asked for, or the only one once it has closed.
        const sitting = !weekly ? null : show && done.includes(show) ? show : info.state === "closed" && done.length === 1 ? done[0] : null;
        if (info.mine === "done" && (!weekly || sitting || taken.length === 0)) {
          const [result, board] = await Promise.all([quizResult(code, sitting), quizLeaderboard(code, sitting)]);
          if (result) return setScreen({ at: "result", info, result, board });
        }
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
    },
    [code],
  );

  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [hydrated, load]);

  const mine = profile?.subjectIds ?? [];

  // The paper takes the whole screen, over the app's frame when there is one.
  if (screen.at === "running") {
    const sat = screen.info.kind === "weekly" ? screen.attempt.subjectIds[0] : undefined;
    const paper = <QuizRunner info={screen.info} attempt={screen.attempt} leaveHref={screen.info.openToAll ? `${base}/${code}` : base} onDone={() => void load(sat)} />;
    return inApp ? <div className="fixed inset-0 z-50 overflow-y-auto bg-background">{paper}</div> : paper;
  }
  if (screen.at === "result") {
    const { info } = screen;
    const another = info.kind === "weekly" && info.state === "open" && offered(info, mine).some((s) => !info.taken?.[s.id]);
    return (
      <>
        {inApp ? <Back toPractice={info.openToAll} /> : <Logo className="mx-auto flex w-full max-w-xl px-4 pt-4" />}
        <QuizResultView
          info={info}
          result={screen.result}
          board={screen.board}
          inApp={inApp}
          onAnother={another ? () => setScreen({ at: "join", info }) : null}
          onRefresh={() => void load(screen.result.bySubject[0]?.id)}
        />
      </>
    );
  }

  if (screen.at === "gate") return <QuizGate code={code} info={screen.info} access={screen.access} base={base} />;

  return (
    <div className={cn("mx-auto w-full max-w-xl", !inApp && "min-h-dvh px-4 pb-10 pt-6")}>
      {inApp ? <Back toPractice={"info" in screen && screen.info.openToAll} /> : <Logo />}
      <div className={cn("space-y-3", inApp ? "mt-1" : "mt-6")}>
        {screen.at === "loading" ? <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" aria-label="Loading" /> : null}
        {screen.at === "error" ? (
          <div className="game-card space-y-4 p-6">
            <h1 className="text-xl font-semibold">{screen.message}</h1>
            <JoinQuizForm base={base} />
          </div>
        ) : null}
        {screen.at === "join" ? (
          <Join
            info={screen.info}
            base={base}
            defaultName={profile?.displayName ?? ""}
            defaultCourse={profile?.desiredCourse ?? ""}
            mine={mine}
            onStart={(attempt) => setScreen({ at: "running", info: screen.info, attempt })}
            onResult={(subjectId) => void load(subjectId)}
          />
        ) : null}
      </div>
    </div>
  );
}

function Detail({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-20 shrink-0 text-muted-foreground">{term}</dt>
      <dd className="min-w-0 flex-1 font-semibold">{value}</dd>
    </div>
  );
}

function Back({ toPractice }: { toPractice?: boolean }) {
  return (
    <Link href={toPractice ? "/community/mock" : "/practice"} className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden /> {toPractice ? "Monthly mock" : "My plan"}
    </Link>
  );
}

interface JoinProps {
  info: QuizInfo;
  base: Base;
  defaultName: string;
  defaultCourse: string;
  mine: string[];
  onStart: (a: QuizAttempt) => void;
  onResult: (subjectId: string) => void;
}

function Join({ info, base, defaultName, defaultCourse, mine, onStart, onResult }: JoinProps) {
  const weekly = info.kind === "weekly";
  const open = !!info.openToAll;
  // A monthly mock is Use of English and a fixed number of others, so that scores compare.
  const need = Math.min(info.maxSubjects, info.subjects.length);
  const englishFirst = [...info.subjects].sort((a, b) => Number(b.id === "english") - Number(a.id === "english"));
  const subjects = weekly ? offered(info, mine) : open ? englishFirst : info.subjects;
  const [name, setName] = useState(defaultName);
  const [course, setCourse] = useState(defaultCourse);
  // A monthly mock shows its rules before the clock starts.
  const [rules, setRules] = useState(false);
  const [editing, setEditing] = useState(false);
  // A weekly quiz starts on the first subject still to take. A mock starts with English and the student's own.
  const [picked, setPicked] = useState(() => {
    const own = subjects
      .filter((s) => !info.taken?.[s.id] && (s.id === "english" || mine.includes(s.id)))
      .sort((a, b) => Number(b.id === "english") - Number(a.id === "english"))
      .map((s) => s.id);
    return own.slice(0, weekly ? 1 : info.maxSubjects);
  });
  const [busy, setBusy] = useState(false);
  const questions = subjects.filter((s) => picked.includes(s.id)).reduce((n, s) => n + s.questions, 0);
  const done = subjects.filter((s) => info.taken?.[s.id] === "done");
  // A signed-in student's details are already known, so they only have to start.
  const ready = open && !editing && defaultName.trim().length >= 2 && mine.length > 0 && picked.length === need;
  const when = (iso: string) => new Date(iso).toLocaleString("en-NG", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  async function start() {
    setBusy(true);
    try {
      const attempt = await startQuiz(info.code, name, picked);
      if (open && course.trim()) void setQuizCourse(info.code, course).catch(() => {});
      onStart(attempt);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't start. Try again.");
      setBusy(false);
    }
  }

  const pick = (id: string) => {
    if (weekly) return setPicked([id]);
    if (open && id === "english") return;
    setPicked(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]);
  };

  if (rules && info.state === "open") {
    return <MockRules title={info.title} minutes={Math.ceil((questions * info.secondsPerQuestion) / 60)} questions={questions} busy={busy} onStart={start} onBack={() => setRules(false)} />;
  }

  return (
    <>
      <header className="rounded-3xl bg-brand-deep p-5 text-white">
        <p className="font-display text-sm font-semibold text-white/75">{open ? "JAMB Prep monthly mock" : info.kind === "mock" ? "Community mock" : "Community quiz"}</p>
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
          {ready ? (
            <dl className="space-y-1 rounded-2xl bg-secondary p-3 text-sm">
              <Detail term="Name" value={name} />
              <Detail term="Subjects" value={subjects.filter((s) => picked.includes(s.id)).map((s) => s.name).join(", ")} />
              <div className="pt-1">
                <button type="button" className="min-h-9 font-semibold text-primary underline" onClick={() => setEditing(true)}>
                  Change
                </button>
              </div>
            </dl>
          ) : null}
          <div className={cn(ready && "hidden")}>
            <label htmlFor="quiz-name" className="mb-1.5 block text-sm font-semibold">Your name</label>
            <Input id="quiz-name" placeholder="As friends will see it" maxLength={30} className="h-12 text-base" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          {open ? (
            <div>
              <label htmlFor="quiz-course" className="mb-1.5 block text-sm font-semibold">Course you want to study (optional)</label>
              <Input id="quiz-course" placeholder="e.g. Medicine" maxLength={60} className="h-12 text-base" value={course} onChange={(e) => setCourse(e.target.value)} />
              <p className="mt-1.5 text-sm text-muted-foreground">Your name, course and score appear on the public mock ranking.</p>
            </div>
          ) : null}
          <fieldset className={cn(ready && "hidden")}>
            <legend className="mb-2 text-sm font-semibold">
              {weekly ? "Choose one subject" : info.subjects.length === 1 ? "Subject" : open ? `Use of English and ${need - 1} more` : `Choose up to ${info.maxSubjects} subjects`}
            </legend>
            <div className="space-y-2.5">
              {subjects.map((s) => {
                const finished = info.taken?.[s.id] === "done";
                const on = picked.includes(s.id);
                const topic = info.week && weekly ? topicFor(info.week, s.id) : null;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={finished ? undefined : on}
                    disabled={!weekly && !on && picked.length >= info.maxSubjects}
                    onClick={() => (finished ? onResult(s.id) : pick(s.id))}
                    className={cn(
                      "flex min-h-15 w-full items-center gap-3 rounded-2xl border-2 border-b-[5px] bg-card px-3 py-2.5 text-left transition disabled:opacity-40",
                      on && "border-primary bg-secondary",
                    )}
                  >
                    <SubjectIcon id={s.id} className="size-10" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-tight">{s.name}</span>
                      <span className="block text-sm text-muted-foreground">
                        {finished ? "Done. See your score" : `${topic ? `${topic} · ` : ""}${s.questions} questions`}
                      </span>
                    </span>
                    {finished ? (
                      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                    ) : (
                      <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-full border-2", on && "border-primary bg-primary text-primary-foreground")}>
                        {on ? <Check className="size-3.5" strokeWidth={3.5} /> : null}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>
          {done.length < subjects.length ? (
            <>
              <p className="flex gap-2 text-sm text-muted-foreground">
                <ListChecks className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {questions ? `${questions} questions in ${Math.ceil((questions * info.secondsPerQuestion) / 60)} minutes. ` : ""}
                  {weekly ? "One attempt for each subject" : "You get one attempt"}, and the timer does not pause.
                </span>
              </p>
              {info.meter ? (
                <p className="rounded-2xl border-2 border-gold bg-gold-soft p-3 text-sm text-gold-ink">
                  Without Premium you get one monthly mock free. Each one after that needs Premium or 2 friends who join with your invite.
                </p>
              ) : null}
              <Button size="xl" className="w-full" disabled={busy || (open ? picked.length !== need : !picked.length) || name.trim().length < 2} onClick={open ? () => setRules(true) : start}>
                {busy ? <Loader2 className="animate-spin" aria-label="Starting" /> : open ? "Start mock" : "Start quiz"}
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">You have taken every one of your subjects.</p>
          )}
        </div>
      ) : (
        <>
          {info.state === "upcoming" ? (
            <>
              <p className="game-card p-4 text-sm">Not open yet. It opens {when(info.opensAt)}. Come back then to take it.</p>
              <ShareQuiz message={`${info.title} opens ${when(info.opensAt)}. Join me:`} link={`${window.location.origin}/quiz/${info.code}`} />
            </>
          ) : (
            <>
              {done.map((s) => (
                <Button key={s.id} variant="outline" size="xl" className="w-full" onClick={() => onResult(s.id)}>
                  See my {s.name} score
                </Button>
              ))}
              {!open && info.code !== activeQuiz()?.code ? (
                <Link href={base} className={buttonVariants({ size: "xl", className: "w-full" })}>
                  Go to this week&apos;s quiz
                </Link>
              ) : null}
            </>
          )}
          {open ? (
            <Link href={base === "/community" ? "/community/mock" : "/mock"} className={buttonVariants({ variant: "outline", size: "xl", className: "w-full" })}>
              See the mock ranking
            </Link>
          ) : (
            <CommunityInvite inApp={base === "/community"} />
          )}
        </>
      )}
    </>
  );
}
