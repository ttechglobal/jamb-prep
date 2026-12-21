"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, BookOpen, CalendarDays, Wallet } from "lucide-react";
import { AnswerCard } from "@/components/ask/answer-card";
import { noteQuestion } from "@/lib/ask/note";
import { respond, type Context } from "@/lib/ask/respond";
import { findCourses, findInstitutions } from "@/lib/ask/static";
import { COMMUNITY_JOIN_URL } from "@/lib/community/links";
import type { Answer } from "@/lib/ask/types";

type Turn = { id: number; question: string; answer?: Answer };

const EXAMPLES = [
  { icon: BookOpen, text: "Subject combination for Law at UNILAG" },
  { icon: Wallet, text: "How much is the JAMB form?" },
  { icon: CalendarDays, text: "When does JAMB registration close?" },
];

const lookups = { findInstitutions, findCourses };

export function Chat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const context = useRef<Context>({});
  const latest = useRef<HTMLLIElement>(null);

  // Shows the newest question at the top of the view, so a long answer is read from its start.
  useEffect(() => {
    latest.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [turns.length, busy]);

  /** `typed` marks the student's own words, which are noted; taps on our buttons are not. */
  async function submit(text: string, typed = false) {
    const asked = text.trim();
    if (asked.length < 2 || busy) return;
    const id = (turns.at(-1)?.id ?? 0) + 1;
    setBusy(true);
    setQuestion("");
    setTurns((all) => [...all, { id, question: asked }]);
    const reply = await respond(asked, context.current, lookups);
    context.current = reply.context;
    if (typed) noteQuestion(asked, !reply.answer.unknown && !reply.answer.failed);
    setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, answer: reply.answer } : turn)));
    setBusy(false);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col px-4 py-5">
          {turns.length === 0 ? (
            <div className="my-auto text-center">
              <h2 className="text-2xl font-semibold sm:text-3xl">What would you like to know?</h2>
              <p className="mt-1 text-muted-foreground">Subject combinations, registration, fees, dates and more.</p>
              <ul className="mt-6 flex flex-col gap-2 text-left">
                {EXAMPLES.map(({ icon: Icon, text }) => (
                  <li key={text}>
                    <button
                      type="button"
                      onClick={() => void submit(text)}
                      className="flex min-h-14 w-full items-center gap-3 rounded-2xl border bg-card px-4 py-3 text-left font-semibold transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <Icon className="size-5 shrink-0 text-primary" aria-hidden />
                      {text}
                    </button>
                  </li>
                ))}
              </ul>
              <Invite />
            </div>
          ) : (
            <ol aria-live="polite" className="flex flex-col gap-6">
              {turns.map((turn, i) => (
                <li key={turn.id} ref={i === turns.length - 1 ? latest : undefined} className="flex scroll-mt-4 flex-col gap-3">
                  <p className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground [overflow-wrap:anywhere]">
                    {turn.question}
                  </p>
                  <div className="rounded-2xl rounded-tl-md border bg-card p-4 shadow-sm sm:p-5">
                    {turn.answer ? <AnswerCard question={turn.question} answer={turn.answer} onChoose={(send) => void submit(send)} /> : <Looking />}
                  </div>
                  {i === turns.length - 1 && turn.answer && !turn.answer.choices ? <Invite /> : null}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      <div className="border-t bg-card px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto w-full max-w-2xl">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit(question, true);
            }}
            className="flex items-end gap-2 rounded-3xl border bg-background p-1.5 pl-4 focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/30"
          >
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void submit(question, true);
                }
              }}
              aria-label="Your question"
              placeholder="Ask about admission or JAMB"
              maxLength={300}
              rows={1}
              className="field-sizing-content max-h-32 min-h-10 flex-1 resize-none bg-transparent py-2 text-base outline-none"
            />
            <button
              type="submit"
              aria-label="Send"
              disabled={busy || question.trim().length < 2}
              className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40"
            >
              <ArrowUp className="size-5" aria-hidden />
            </button>
          </form>
          <p className="mt-1.5 text-center text-xs text-muted-foreground">
            Not affiliated with JAMB. Check before you act. Questions are saved without your name.{" "}
            <Link href="/privacy" className="underline">
              Privacy
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

/** Where we hope a visitor goes next. */
function Invite() {
  return (
    <aside className="mt-3 rounded-2xl bg-secondary px-4 py-3 text-center text-sm">
      <p className="font-semibold">Writing JAMB? Practise past questions free.</p>
      <p className="mt-2 flex flex-wrap justify-center gap-2">
        <Link href="/" className="inline-flex min-h-10 items-center rounded-full bg-primary px-4 font-semibold text-primary-foreground">
          Practise on JAMB Prep
        </Link>
        <a
          href={COMMUNITY_JOIN_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-10 items-center rounded-full border border-primary/40 bg-card px-4 font-semibold text-primary"
        >
          Join our community
        </a>
      </p>
    </aside>
  );
}

function Looking() {
  return (
    <p className="flex items-center gap-2 text-muted-foreground" role="status">
      <span aria-hidden className="flex gap-1">
        {[0, 150, 300].map((delay) => (
          <span key={delay} style={{ animationDelay: `${delay}ms` }} className="size-2 rounded-full bg-primary motion-safe:animate-pulse" />
        ))}
      </span>
      Looking it up…
    </p>
  );
}
