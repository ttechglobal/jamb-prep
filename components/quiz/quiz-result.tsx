"use client";

import { ClipboardCheck, Clock, Loader2, Lock, Target, Trophy } from "lucide-react";
import { useState } from "react";
import { Confetti, Meter, Stars, SubjectIcon } from "@/components/game/game-ui";
import { CommunityInvite, ShareQuiz } from "@/components/quiz/invite";
import { AnswerReview } from "@/components/results/answer-review";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppState } from "@/lib/app-state";
import { normalisePhone, phoneToEmail } from "@/lib/auth/phone";
import { subjectStyle } from "@/lib/game/subject-style";
import type { LeaderRow, QuizInfo, QuizResult } from "@/lib/quiz/client";
import { toSessionResult } from "@/lib/quiz/session";
import { cn } from "@/lib/utils";

/** Sign-up on the result page itself. It upgrades the guest in place, so the score stays theirs. */
function UnlockAnswers({ onDone }: { onDone: () => void }) {
  const { register } = useAppState();
  const [who, setWho] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const phone = normalisePhone(who);
    const email = phone ? phoneToEmail(phone) : who.trim();
    if (!email.includes("@")) return setMessage("Enter a Nigerian phone number or an email address.");
    if (password.length < 8) return setMessage("Password must be at least 8 characters.");
    setBusy(true);
    setMessage("");
    try {
      if ((await register(email, password)) === "confirm_email") setMessage(`Open the link we sent to ${email}, then come back to this page.`);
      else onDone();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border-2 border-b-[5px] border-gold-edge bg-gold-soft p-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-gold-ink">
        <Lock className="size-5 shrink-0" aria-hidden /> Create a free account to see your answers
      </h2>
      <Input aria-label="Phone number or email" placeholder="Phone number or email" className="bg-card" value={who} onChange={(e) => setWho(e.target.value)} />
      <Input aria-label="Password" type="password" placeholder="Password (8 or more characters)" autoComplete="new-password" className="bg-card" value={password} onChange={(e) => setPassword(e.target.value)} />
      {message ? <p role="status" className="text-sm font-medium text-gold-ink">{message}</p> : null}
      <Button type="submit" variant="gold" size="xl" className="w-full" disabled={busy}>
        {busy ? <Loader2 className="animate-spin" aria-label="Creating account" /> : "Create account"}
      </Button>
    </form>
  );
}

const HEADLINES = ["Keep going!", "Good effort!", "Great work!", "Excellent!"];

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
  onRefresh: () => void;
}

export function QuizResultView({ info, result, board, inApp, onAnother, onRefresh }: ResultProps) {
  const [reviewing, setReviewing] = useState(false);
  const percent = Math.round((result.correct / result.total) * 100);
  const stars = percent >= 80 ? 3 : percent >= 60 ? 2 : percent >= 40 ? 1 : 0;
  const closes = new Date(result.closesAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
  const open = info.state === "open";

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
        <Stat icon={<Target className="size-5 text-primary" aria-hidden />} value={`${result.correct}/${result.total}`} label={`${percent}% correct`} className="bg-secondary" />
        <Stat icon={<Trophy className="size-5 text-gold-edge" aria-hidden />} value={`#${result.rank}`} label={`of ${result.finishers} so far`} className="bg-gold-soft" />
        <Stat icon={<Clock className="size-5 text-sky" aria-hidden />} value={formatDuration(result.durationSec)} label="Time" className="bg-sky-soft" />
      </section>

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
      {result.locked === "account" ? <UnlockAnswers onDone={onRefresh} /> : null}
      {result.locked === "until_close" ? <p className="game-card p-4 text-sm">Answers and explanations open when the quiz closes: {closes}. Come back with the same link.</p> : null}

      <ShareQuiz
        message={open ? `I scored ${result.correct}/${result.total} on ${info.title}. Can you beat me?` : "Take this week's 300+ Community quiz:"}
        link={`${window.location.origin}${open ? `/quiz/${info.code}` : "/quiz"}`}
      />

      <section aria-labelledby="board-title" className="game-card p-4">
        <h2 id="board-title" className="text-lg font-semibold">Leaderboard</h2>
        <ol className="mt-1 divide-y">
          {board.map((r, i) => (
            <li key={i} className={cn("flex justify-between gap-3 py-2 text-sm", r.me && "font-semibold text-primary")}>
              <span className="min-w-0 truncate">{r.rank}. {r.name}</span>
              <span className="tabular-nums">{r.correct}/{r.total}</span>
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
