"use client";

import Link from "next/link";
import { Loader2, Lock } from "lucide-react";
import { useState } from "react";
import { Blocks } from "@/components/content/blocks";
import { SharedContextPanel } from "@/components/content/shared-context";
import { SolutionView } from "@/components/content/solution-view";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppState } from "@/lib/app-state";
import { normalisePhone, phoneToEmail } from "@/lib/auth/phone";
import type { LeaderRow, QuizResult } from "@/lib/quiz/client";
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
    <form onSubmit={submit} className="game-card mt-4 space-y-3 p-5">
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        <Lock className="size-5" aria-hidden /> Create a free account to see your answers
      </h2>
      <Input aria-label="Phone number or email" placeholder="Phone number or email" value={who} onChange={(e) => setWho(e.target.value)} />
      <Input aria-label="Password" type="password" placeholder="Password (8 or more characters)" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      {message ? <p role="status" className="text-sm font-medium">{message}</p> : null}
      <Button type="submit" size="xl" className="w-full" disabled={busy}>
        {busy ? <Loader2 className="animate-spin" aria-label="Creating account" /> : "Create account"}
      </Button>
    </form>
  );
}

export function QuizResultView({ result, board, onRefresh }: { result: QuizResult; board: LeaderRow[]; onRefresh: () => void }) {
  const closes = new Date(result.closesAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div>
      <div className="game-card p-6 text-center">
        <p className="font-display text-5xl font-semibold">
          {result.correct}/{result.total}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {result.name}, you are number {result.rank} of {result.finishers} so far
        </p>
        <ul className="mt-4 space-y-1 text-left text-sm">
          {result.bySubject.map((s) => (
            <li key={s.id} className="flex justify-between">
              <span>{s.name}</span>
              <span className="font-semibold tabular-nums">{s.correct}/{s.total}</span>
            </li>
          ))}
        </ul>
      </div>

      {result.locked === "account" ? <UnlockAnswers onDone={onRefresh} /> : null}
      {result.locked === "until_close" ? <p className="game-card mt-4 p-5 text-sm">Answers and explanations open when the quiz closes: {closes}. Come back with the same code.</p> : null}

      <Link href="/start" className={cn(buttonVariants({ size: "xl" }), "mt-4 w-full")}>
        Practise your weak topics
      </Link>

      <h2 className="mt-7 text-xl font-semibold">Leaderboard</h2>
      <ol className="mt-2 divide-y">
        {board.map((r, i) => (
          <li key={i} className={cn("flex justify-between gap-3 px-1 py-2", r.me && "font-semibold text-primary")}>
            <span className="min-w-0 truncate">{r.rank}. {r.name}</span>
            <span className="tabular-nums">{r.correct}/{r.total}</span>
          </li>
        ))}
      </ol>

      {result.review ? (
        <>
          <h2 className="mt-7 text-xl font-semibold">Your answers</h2>
          {result.review.map((r, i) => (
            <article key={r.position} className="game-card mt-3 p-4">
              <p className="mb-2 text-sm font-semibold">
                Question {i + 1}: {r.selected === r.correctOption ? "correct" : r.selected ? "wrong" : "not answered"}
              </p>
              {r.question.context ? <SharedContextPanel context={r.question.context} /> : null}
              <Blocks blocks={r.question.stem} />
              <ul className="mt-3 space-y-1.5">
                {r.question.options.map((o) => (
                  <li
                    key={o.key}
                    className={cn(
                      "grid grid-cols-[1.5rem_1fr] gap-2 rounded-xl border p-2",
                      o.key === r.correctOption && "border-2 border-primary bg-primary/10",
                      o.key === r.selected && o.key !== r.correctOption && "border-2 border-destructive",
                    )}
                  >
                    <span className="font-semibold">{o.key}</span>
                    <Blocks blocks={o.blocks} enlarge={false} />
                  </li>
                ))}
              </ul>
              {r.solution ? (
                <>
                  <Blocks blocks={r.solution.answer} className="mt-3 text-[0.95rem]" />
                  <SolutionView solution={r.solution} selected={r.selected} omit="answer" />
                </>
              ) : null}
            </article>
          ))}
        </>
      ) : null}
    </div>
  );
}
