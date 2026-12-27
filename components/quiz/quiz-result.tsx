"use client";

import { ChevronRight, ClipboardCheck, Clock, Lock, Target, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Confetti, Meter, Stars, SubjectIcon } from "@/components/game/game-ui";
import { CommunityInvite, ShareQuiz } from "@/components/quiz/invite";
import { MockBoard } from "@/components/quiz/mock-board";
import { ShareScoreCard } from "@/components/quiz/score-card";
import { usePremium } from "@/hooks/use-premium";
import { MockInvite, useInviteCode } from "@/components/quiz/mock-invite";
import { PremiumCard } from "@/components/premium/premium-card";
import { AnswerReview } from "@/components/results/answer-review";
import { Button, buttonVariants } from "@/components/ui/button";
import { track, trackOnce } from "@/lib/analytics";
import { useAppState } from "@/lib/app-state";
import { COMMUNITY_JOIN_URL } from "@/lib/community/links";
import { subjectStyle } from "@/lib/game/subject-style";
import { type LeaderRow, type QuizInfo, type QuizResult, quizLeave } from "@/lib/quiz/client";
import { toSessionResult } from "@/lib/quiz/session";
import { cn } from "@/lib/utils";

/** The way to an account from the result. Signing up upgrades the guest in place, so the score stays theirs. */
function UnlockAnswers({ code, note }: { code: string; note?: string }) {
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
      <h2 id="unlock-title" className="flex items-center gap-2 text-lg font-semibold text-gold-ink">
        <Lock className="size-5 shrink-0" aria-hidden /> Create a free account to see your answers
      </h2>
      {note ? <p className="text-sm text-gold-ink">{note}</p> : null}
      <Link href={`/register?mock=${code}`} onClick={() => count("tapped")} className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
        Create account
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

function formatDuration(sec: number) {
  const m = Math.floor(sec / 60);
  return m ? `${m}m ${sec % 60}s` : `${sec}s`;
}

interface ResultProps {
  info: QuizInfo;
  result: QuizResult;
  board: LeaderRow[];
  inApp: boolean;
  /** Present while there is another subject to take. */
  onAnother: (() => void) | null;
}

export function QuizResultView({ info, result, board, inApp, onAnother }: ResultProps) {
  const [reviewing, setReviewing] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (info.openToAll) quizLeave(info.code, 0).then(setLeft, () => {});
  }, [info.code, info.openToAll]);
  const percent = Math.round((result.correct / result.total) * 100);
  const stars = percent >= 80 ? 3 : percent >= 60 ? 2 : percent >= 40 ? 1 : 0;
  const closes = new Date(result.closesAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
  // A late entry, or a look back after the close, is past the mock's own window.
  const open = info.state === "open" && !info.late;
  const { profile } = useAppState();
  const premium = usePremium();
  const invite = useInviteCode();
  const inside = inApp || !!profile;
  // A metered mock has its own Premium card below, with the invite.
  const offer = !!profile && !premium && !info.meter;
  const score = info.openToAll ? (result.score ?? null) : null;
  const shown = score === null ? `${result.correct}/${result.total}` : `${score}/400`;
  const weak = result.weakTopics ?? [];
  const names = new Map(result.bySubject.map((s) => [s.id, s.name]));

  if (reviewing && result.review) {
    const review = <AnswerReview result={toSessionResult(info.code, result)} onClose={() => setReviewing(false)} />;
    return inApp ? <div className="fixed inset-0 z-50 overflow-y-auto bg-background">{review}</div> : review;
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
        <Stat icon={<Target className="size-5 text-primary" aria-hidden />} value={shown} label={score === null ? `${percent}% correct` : "Your score"} className="bg-secondary" />
        <Stat icon={<Trophy className="size-5 text-gold-edge" aria-hidden />} value={`#${result.rank}`} label={`of ${result.finishers} so far`} className="bg-gold-soft" />
        <Stat icon={<Clock className="size-5 text-sky" aria-hidden />} value={formatDuration(result.durationSec)} label="Time" className="bg-sky-soft" />
      </section>

      {/* Directly under the score, so a guest meets it without scrolling. */}
      {result.locked === "account" ? (
        <UnlockAnswers code={info.code} note={info.openToAll && open ? `Every answer, explained, opens ${closes}. Your score stays saved to you.` : undefined} />
      ) : null}

      {score !== null ? <ShareScoreCard challenge data={{ title: info.title, name: result.name, score, rank: result.rank }} /> : null}

      {left !== null ? (
        <p className={cn("rounded-2xl p-3 text-sm font-semibold", left ? "bg-danger-soft text-destructive" : "bg-secondary")}>
          {left ? `You left the mock ${left} ${left === 1 ? "time" : "times"} while taking it.` : "You stayed on the mock from start to finish."}
        </p>
      ) : null}

      <ul className="game-card space-y-3 p-4" aria-label="Score by subject">
        {result.bySubject.map((s) => (
          <li key={s.id} className="flex items-center gap-3">
            <SubjectIcon id={s.id} className="size-9" />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-2 text-sm">
                <span className="min-w-0 font-semibold leading-tight">{s.name}</span>
                <span className="shrink-0 font-display font-semibold tabular-nums">{s.correct}/{s.total}</span>
              </div>
              <Meter percent={(s.correct / s.total) * 100} label={`${s.name} score`} className="mt-1 h-2" color={subjectStyle(s.id).color} />
            </div>
          </li>
        ))}
      </ul>

      {score !== null ? (
        <section aria-labelledby="next-title" className="rounded-3xl bg-brand-deep p-5 text-white">
          <h2 id="next-title" className="text-xl font-semibold text-balance">{mockAdvice(score)}</h2>
          <p className="mt-1 text-sm text-white/80">
            {premium
              ? "Well done, keep practising. Your dream score awaits you."
              : offer
                ? "Get Premium to practise thousands more questions before the next one."
                : "Past questions with explanations, topics to study and full CBT mocks on JAMB Prep."}
          </p>
          {/* A guest has the account card above instead, so there is one thing to do. */}
          {result.locked === "account" ? null : (
            <Link href={inside ? "/practice" : "/start"} className={buttonVariants({ variant: "gold", size: "xl", className: "mt-4 w-full" })}>
              {inside ? "Practise now" : "Start practising free"}
            </Link>
          )}
          {offer ? (
            <Link href="/upgrade" className={buttonVariants({ variant: "outline", size: "xl", className: "mt-2 w-full text-foreground" })}>
              Get Premium
            </Link>
          ) : null}
        </section>
      ) : null}

      {/* A quiet line: the score and the account come first. */}
      {info.openToAll ? (
        <p className="text-center">
          <a href={COMMUNITY_JOIN_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
            Join the 300+ Community
          </a>
        </p>
      ) : null}

      {weak.length ? (
        <section aria-labelledby="weak-title" className="game-card p-4">
          <h2 id="weak-title" className="text-lg font-semibold">Topics to work on</h2>
          <ul className="mt-1 divide-y">
            {weak.map((w) => {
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
                  {inside ? (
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
        </section>
      ) : null}

      {info.meter ? (
        <>
          <PremiumCard title="Take the next mock too">Premium gives you every monthly mock, the full study plan and thousands of questions.</PremiumCard>
          <MockInvite code={info.code} friends={info.meter.friends} />
        </>
      ) : null}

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

      {/* A mock is shared from the challenge button under the score. */}
      {score === null ? (
        <ShareQuiz
          message={open ? `I scored ${shown} on ${info.title}. Can you beat me?` : "Take this week's 300+ Community quiz:"}
          link={`${window.location.origin}${open ? `/quiz/${info.code}${invite ? `?ref=${invite}` : ""}` : "/quiz"}`}
        />
      ) : null}

      <section aria-labelledby="board-title" className="game-card p-4">
        <h2 id="board-title" className="text-lg font-semibold">Leaderboard</h2>
        {info.openToAll ? (
          <MockBoard rows={board} />
        ) : (
          <ol className="mt-1 divide-y">
            {board.map((r, i) => (
              <li key={i} className={cn("flex justify-between gap-3 py-2 text-sm", r.me && "font-semibold text-primary")}>
                <span className="min-w-0 truncate">{r.rank}. {r.name}</span>
                <span className="tabular-nums">{`${r.correct}/${r.total}`}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {info.openToAll ? null : <CommunityInvite inApp={inApp} />}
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
