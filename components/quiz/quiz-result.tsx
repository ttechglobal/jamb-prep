"use client";

import { ChartColumn, ChevronDown, ChevronRight, ClipboardCheck, Clock, Lock, Target, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Confetti, Meter, Stars, SubjectIcon } from "@/components/game/game-ui";
import { CommunityInvite, ShareQuiz } from "@/components/quiz/invite";
import { duration, MockAnalysis } from "@/components/quiz/mock-analysis";
import { MockBoard } from "@/components/quiz/mock-board";
import { ShareScoreCard } from "@/components/quiz/score-card";
import { usePremium } from "@/hooks/use-premium";
import { MockInvite, useInviteCode } from "@/components/quiz/mock-invite";
import { PremiumCard } from "@/components/premium/premium-card";
import { AnswerReview } from "@/components/results/answer-review";
import { Button, buttonVariants } from "@/components/ui/button";
import { track, trackOnce } from "@/lib/analytics";
import { useAppState } from "@/lib/app-state";
import { subjectStyle } from "@/lib/game/subject-style";
import { type LeaderRow, type QuizInfo, type QuizResult, quizLeave } from "@/lib/quiz/client";
import { toSessionResult } from "@/lib/quiz/session";
import { cn } from "@/lib/utils";

/** The way to an account from the result. Signing up upgrades the guest in place, so the score stays theirs. */
function UnlockAnswers({ code, note, title = "Create a free account to see your answers", children }: { code: string; note?: string; title?: string; children?: React.ReactNode }) {
  const card = useRef<HTMLElement>(null);
  // How far guests get, for the admin Mock page. The sign-up page counts the rest.
  const count = (step: string) => void track("mock_signup", { code, step });

  useEffect(() => {
    const once = (step: string) => trackOnce("mock_signup", { code, step }, `mock_signup:${code}:${step}`);
    once("shown");
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        once("seen");
        seen.disconnect();
      },
      { threshold: 0.5 },
    );
    seen.observe(card.current!);
    return () => seen.disconnect();
  }, [code]);

  return (
    <section ref={card} aria-labelledby="unlock-title" className="space-y-3 rounded-2xl border-2 border-b-[5px] border-gold-edge bg-gold-soft p-4">
      {children}
      <h2 id="unlock-title" className="flex items-center gap-2 text-lg font-semibold text-gold-ink">
        <Lock className="size-5 shrink-0" aria-hidden /> {title}
      </h2>
      {note ? <p className="text-sm text-gold-ink">{note}</p> : null}
      <Link href={`/register?mock=${code}`} onClick={() => count("tapped")} className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
        Create free account
      </Link>
      <p className="text-center text-sm text-gold-ink">
        Have an account?{" "}
        <Link href={`/login?mock=${code}`} onClick={() => count("sign_in")} className="inline-block min-h-9 font-semibold underline">
          Sign in
        </Link>
      </p>
    </section>
  );
}

const HEADLINES = ["Keep going!", "Good effort!", "Great work!", "Excellent!"];

/** The line under a mock score, out of 400. */
function mockAdvice(score: number) {
  if (score >= 280) return "A strong score. Keep practising to hold it and climb.";
  if (score >= 200) return "Good work. A little practice every day can take you higher.";
  return "Keep practising. The topics you missed are where your next marks are.";
}

interface ResultProps {
  info: QuizInfo;
  result: QuizResult;
  board: LeaderRow[];
  inApp: boolean;
  /** Present while there is another subject to take. */
  onAnother: (() => void) | null;
}

/** A mock's result: the score, one thing to do, what to work on, and where they stand. */
function MockResult({ info, result, board, inApp, score, onReview, onAnalysis }: Omit<ResultProps, "onAnother"> & { score: number; onReview: () => void; onAnalysis: () => void }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    quizLeave(info.code, 0).then(setLeft, () => {});
  }, [info.code]);
  const { profile } = useAppState();
  const premium = usePremium();
  const inside = inApp || !!profile;
  const guest = result.locked === "account";
  // A late entry, or a look back after the close, is past the mock's own window.
  const open = info.state === "open" && !info.late;
  const closes = closingTime(result.closesAt);
  const weak = (result.weakTopics ?? []).slice(0, 3);
  const names = new Map(result.bySubject.map((s) => [s.id, s.name]));
  // The top three, then their own place if it is lower.
  const top = board.slice(0, 3);
  const mine = board.find((r) => r.me) ?? { rank: result.rank, name: result.name, score, correct: result.correct, total: result.total, me: true };
  const places = top.some((r) => r.me) ? top : [...top, mine];
  const month = info.opensAt.slice(0, 7);
  const primary = guest || !!result.review;
  const subjects = (
    <ul className="space-y-2.5" aria-label="Score by subject">
      {result.bySubject.map((s) => (
        <SubjectScore key={s.id} subject={s} />
      ))}
    </ul>
  );
  const topics = weak.length ? (
    <>
      <h2 className="text-lg font-semibold">Topics to work on</h2>
      <WeakTopics topics={weak} names={names} linked={inside} />
    </>
  ) : null;

  return (
    <div className={cn("mx-auto w-full max-w-xl space-y-3", !inApp && "px-4 pb-10 pt-4")}>
      <section aria-labelledby="result-title" className="game-card p-4">
        <p className="font-display text-sm font-semibold text-muted-foreground">{info.title}</p>
        <h1 id="result-title" className="mt-1 font-display text-5xl font-semibold tabular-nums">
          {score}
          <span className="text-xl text-muted-foreground">/400</span>
        </h1>
        <p className="mt-1 font-semibold">
          #{result.rank} of {result.finishers}
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-center">
          <TimeFigure term="Total time" value={duration(result.durationSec)} />
          <TimeFigure term="Average a question" value={duration(Math.round(result.durationSec / result.total))} />
        </dl>
        <p className="mt-3 text-sm text-muted-foreground">{mockAdvice(score)}</p>
        {left !== null ? (
          <p className={cn("mt-1 text-sm", left ? "font-semibold text-destructive" : "text-muted-foreground")}>
            {left ? `You left the mock ${left} ${left === 1 ? "time" : "times"} while taking it.` : "You stayed on the mock from start to finish."}
          </p>
        ) : null}
        {guest ? null : premium ? (
          <div className="mt-3 border-t pt-3">{subjects}</div>
        ) : (
          // Folded for a free account, not locked: the topics are what a guest was promised for signing up.
          <details className="group mt-3 border-t">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold text-primary [&::-webkit-details-marker]:hidden">
              See full breakdown
              <ChevronDown className="size-5 transition group-open:rotate-180" aria-hidden />
            </summary>
            {subjects}
            {topics ? <div className="mt-4">{topics}</div> : null}
          </details>
        )}
      </section>

      {guest ? (
        <UnlockAnswers
          code={info.code}
          title="Create a free account to see your answers, full breakdown and topics to work on"
          note={open ? `Answers open ${closes}. Your score stays saved to you.` : undefined}
        >
          <LockedBreakdown subject={result.bySubject[0]} topic={weak[0]} />
        </UnlockAnswers>
      ) : null}
      {result.review ? (
        <Button size="xl" className="w-full" onClick={onReview}>
          <ClipboardCheck aria-hidden />
          Review answers
        </Button>
      ) : null}
      {premium && result.review ? (
        <Button size="xl" variant="outline" className="w-full" onClick={onAnalysis}>
          <ChartColumn aria-hidden />
          See full analysis
        </Button>
      ) : null}
      {result.locked === "until_close" ? (
        <p className="game-card p-4 text-sm">
          {premium ? "Answers and your full analysis" : "Answers and explanations"} open when the mock closes: {closes}.
        </p>
      ) : null}

      {/* A guest has one thing to do first: the account. */}
      {!guest && !premium ? (
        <PremiumCard title="Take the next mock too" footer={info.meter ? <MockInvite code={info.code} friends={info.meter.friends} compact /> : null}>
          Premium gives you every monthly mock, thousands of questions, a full analysis of your performance and your topics to work on.
        </PremiumCard>
      ) : null}

      <ShareScoreCard download quiet={primary} data={{ title: info.title, name: result.name, score, rank: result.rank }} />

      {premium && topics ? <section className="game-card p-4">{topics}</section> : null}

      <section aria-labelledby="board-title" className="game-card p-4">
        <h2 id="board-title" className="mb-1 text-lg font-semibold">Leaderboard</h2>
        <MockBoard rows={places} />
        <Link href={`/mock/${month}`} className={buttonVariants({ variant: "outline", size: "lg", className: "mt-2 w-full" })}>
          See full leaderboard
        </Link>
      </section>
    </div>
  );
}

function TimeFigure({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex flex-col-reverse rounded-2xl bg-muted px-2 py-2">
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="font-display text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** A guest's taste of the analysis: one subject and the weakest topic. The locked rows are blank bars, not real figures. */
function LockedBreakdown({ subject, topic }: { subject?: QuizResult["bySubject"][number]; topic?: NonNullable<QuizResult["weakTopics"]>[number] }) {
  return (
    <div className="space-y-3 rounded-2xl bg-card p-3">
      <p className="font-display font-semibold">Your breakdown</p>
      {subject ? (
        <ul>
          <SubjectScore subject={subject} />
        </ul>
      ) : null}
      {topic ? (
        <p className="border-t pt-2 text-sm">
          <span className="text-muted-foreground">Work on: </span>
          <span className="font-semibold">{topic.topic}</span>
        </p>
      ) : null}
      {["w-2/3", "w-1/2"].map((width) => (
        <div key={width} aria-hidden className="flex items-center gap-3">
          <span className="size-9 shrink-0 rounded-full bg-muted" />
          <span className={cn("h-3 rounded-full bg-muted blur-[2px]", width)} />
          <Lock className="ml-auto size-4 shrink-0 text-muted-foreground" />
        </div>
      ))}
    </div>
  );
}

function SubjectScore({ subject: s }: { subject: QuizResult["bySubject"][number] }) {
  return (
    <li className="flex items-center gap-3">
      <SubjectIcon id={s.id} className="size-9" />
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-2 text-sm">
          <span className="min-w-0 font-semibold leading-tight">{s.name}</span>
          <span className="shrink-0 font-display font-semibold tabular-nums">{s.correct}/{s.total}</span>
        </div>
        <Meter percent={(s.correct / s.total) * 100} label={`${s.name} score`} className="mt-1 h-2" color={subjectStyle(s.id).color} />
      </div>
    </li>
  );
}

/** Each topic opens practice for its subject, for someone who is in the app. */
function WeakTopics({ topics, names, linked }: { topics: NonNullable<QuizResult["weakTopics"]>; names: Map<string, string>; linked: boolean }) {
  return (
    <ul className="mt-1 divide-y">
      {topics.map((w) => {
        const row = (
          <>
            <SubjectIcon id={w.subjectId} className="size-9" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block font-semibold">{w.topic}</span>
              <span className="block text-sm text-muted-foreground">
                {names.get(w.subjectId)} · {w.correct} of {w.total} right
              </span>
            </span>
          </>
        );
        return (
          <li key={`${w.subjectId}-${w.topic}`}>
            {linked ? (
              <Link href={`/practice/subject?s=${w.subjectId}`} className="flex min-h-14 items-center gap-3 py-2">
                {row}
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            ) : (
              <div className="flex min-h-14 items-center gap-3 py-2">{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const closingTime = (iso: string) => new Date(iso).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });

export function QuizResultView({ info, result, board, inApp, onAnother }: ResultProps) {
  const [reviewing, setReviewing] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  const percent = Math.round((result.correct / result.total) * 100);
  const stars = percent >= 80 ? 3 : percent >= 60 ? 2 : percent >= 40 ? 1 : 0;
  const closes = closingTime(result.closesAt);
  const open = info.state === "open";
  const invite = useInviteCode();
  const shown = `${result.correct}/${result.total}`;

  if (reviewing && result.review) {
    const review = <AnswerReview result={toSessionResult(info.code, result)} onClose={() => setReviewing(false)} />;
    return inApp ? <div className="fixed inset-0 z-50 overflow-y-auto bg-background">{review}</div> : review;
  }

  if (analysing && result.review) {
    const analysis = <MockAnalysis result={result} allowedSec={result.total * info.secondsPerQuestion} onClose={() => setAnalysing(false)} />;
    return inApp ? <div className="fixed inset-0 z-50 overflow-y-auto bg-background">{analysis}</div> : analysis;
  }

  const score = info.openToAll ? (result.score ?? null) : null;
  if (score !== null) {
    return <MockResult info={info} result={result} board={board} inApp={inApp} score={score} onReview={() => setReviewing(true)} onAnalysis={() => setAnalysing(true)} />;
  }

  return (
    <div className={cn("mx-auto w-full max-w-xl space-y-3", !inApp && "px-4 pb-10 pt-6")}>
      <section aria-labelledby="result-title" className="text-center">
        {stars >= 2 ? <Confetti /> : null}
        <p className="font-display text-sm font-semibold text-muted-foreground">{info.title}</p>
        <Stars count={stars} className="mt-3" />
        <h1 id="result-title" className="mt-3 text-3xl font-semibold">
          {HEADLINES[stars]}
        </h1>
        <p className="mt-0.5 text-muted-foreground">{result.name}, here is how you did.</p>
      </section>

      <section aria-label="Your score" className="grid grid-cols-3 gap-2.5 pt-2">
        <Stat icon={<Target className="size-5 text-primary" aria-hidden />} value={shown} label={`${percent}% correct`} className="bg-secondary" />
        <Stat icon={<Trophy className="size-5 text-gold-edge" aria-hidden />} value={`#${result.rank}`} label={`of ${result.finishers} so far`} className="bg-gold-soft" />
        <Stat icon={<Clock className="size-5 text-sky" aria-hidden />} value={duration(result.durationSec)} label="Time" className="bg-sky-soft" />
      </section>

      {/* Directly under the score, so a guest meets it without scrolling. */}
      {result.locked === "account" ? <UnlockAnswers code={info.code} /> : null}

      <ul className="game-card space-y-3 p-4" aria-label="Score by subject">
        {result.bySubject.map((s) => (
          <SubjectScore key={s.id} subject={s} />
        ))}
      </ul>

      {onAnother ? (
        <Button size="xl" className="w-full" onClick={onAnother}>
          Take another subject
        </Button>
      ) : null}
      {result.review ? (
        <Button size="xl" variant="outline" className="w-full" onClick={() => setReviewing(true)}>
          <ClipboardCheck aria-hidden />
          Review answers
        </Button>
      ) : null}
      {result.locked === "until_close" ? <p className="game-card p-4 text-sm">Answers and explanations open when the quiz closes: {closes}. Come back with the same link.</p> : null}

      <ShareQuiz
        message={open ? `I scored ${shown} on ${info.title}. Can you beat me?` : "Take this week's 300+ Community quiz:"}
        link={`${window.location.origin}${open ? `/quiz/${info.code}${invite ? `?ref=${invite}` : ""}` : "/quiz"}`}
      />

      <section aria-labelledby="board-title" className="game-card p-4">
        <h2 id="board-title" className="text-lg font-semibold">Leaderboard</h2>
        <ol className="mt-1 divide-y">
          {board.map((r, i) => (
            <li key={i} className={cn("flex justify-between gap-3 py-2 text-sm", r.me && "font-semibold text-primary")}>
              <span className="min-w-0 truncate">{r.rank}. {r.name}</span>
              <span className="tabular-nums">{`${r.correct}/${r.total}`}</span>
            </li>
          ))}
        </ol>
      </section>

      <CommunityInvite inApp={inApp} />
    </div>
  );
}

function Stat({ icon, value, label, className }: { icon: React.ReactNode; value: string; label: string; className?: string }) {
  return (
    <div className={cn("min-w-0 rounded-2xl px-1.5 py-3 text-center sm:px-3", className)}>
      <span className="mx-auto grid place-items-center">{icon}</span>
      <p className="mt-1 font-display text-lg font-semibold leading-tight sm:text-xl">{value}</p>
      <p className="text-xs leading-tight text-muted-foreground">{label}</p>
    </div>
  );
}
