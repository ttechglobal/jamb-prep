"use client";

import { ChevronLeft, Flame } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SolutionView } from "@/components/content/solution-view";
import { MilestoneCard, PremiumCard, RepeatsCard, SetDoneCard } from "@/components/shorts/cards";
import { Sheet, chunky } from "@/components/shorts/parts";
import { QuestionSlide, type Answered } from "@/components/shorts/question-slide";
import { ShareSheet } from "@/components/shorts/share-sheet";
import { trackDaily } from "@/lib/analytics";
import { useAppState } from "@/lib/app-state";
import { data } from "@/lib/data";
import { dayKey, liveStreak } from "@/lib/game/rules";
import { isPremium } from "@/lib/premium";
import { closeSet, nextSet, SHORTS_BG, ShortsError, skipQuestion, toggleSaved, type ShortsSet } from "@/lib/shorts/client";
import { dayKey as localDay } from "@/lib/study/focus-log";
import type { OptionKey } from "@/lib/types";

const MILESTONES = [10, 20, 50];
/** The same key the Premium popup reads, so a student is asked once a day, not twice. */
const PROMPT_DAY = "jp:premium-prompt-day";

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the card may show again.
  }
};

/** Sets finished today, kept so leaving and coming back does not start the count again. */
function countSet() {
  const [day, n] = (read("jp:shorts:sets") ?? "").split(":");
  const count = day === localDay() ? Number(n) + 1 : 1;
  write("jp:shorts:sets", `${localDay()}:${count}`);
  return count;
}

type Card = { type: "milestone"; count: number } | { type: "premium" } | { type: "repeats"; subjectId: string };

export function ShortsFeed() {
  const router = useRouter();
  const { profile, progress, setProgress } = useAppState();
  const free = !isPremium(profile?.premiumUntil);

  const [set, setSet] = useState<ShortsSet | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(Answered | null)[]>([]);
  const [saved, setSaved] = useState<boolean[]>([]);
  const [pending, setPending] = useState<OptionKey | null>(null);
  const [busy, setBusy] = useState(false);
  /** Cards waiting to be shown before the next screen, and the set-finished card. */
  const [cards, setCards] = useState<Card[]>([]);
  const [done, setDone] = useState(false);
  const [upcoming, setUpcoming] = useState<ShortsSet | null>(null);
  const [sheet, setSheet] = useState<"explain" | "share" | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Today's numbers: read once from the database, then counted here. */
  const [today, setToday] = useState({ answered: 0, right: 0, yesterday: 0 });

  const open = useRef<string | null>(null);
  const started = useRef(false);
  const fetching = useRef<Promise<void> | null>(null);
  /** Earned by an answer, and shown only after Continue so the result is seen first. */
  const milestone = useRef<number | null>(null);
  const premiumDue = useRef(false);

  const show = useCallback(
    (next: ShortsSet) => {
      open.current = next.sessionId;
      setSet(next);
      setUpcoming(null);
      setIndex(0);
      setAnswers(next.questions.map(() => null));
      setSaved(next.questions.map((q) => q.saved));
      setDone(false);
      const key = `jp:shorts:repeats:${next.subjectId}`;
      if (free && next.repeating && !read(key)) {
        write(key, "1");
        setCards([{ type: "repeats", subjectId: next.subjectId }]);
      }
    },
    [free],
  );

  const refreshProgress = useCallback(() => {
    data.getProgress().then(setProgress, () => {});
  }, [setProgress]);

  const start = useCallback(() => {
    setError(null);
    nextSet().then(
      (next) => {
        setToday(next.today);
        show(next);
      },
      (e: ShortsError) => setError(e.message),
    );
  }, [show]);

  useEffect(() => {
    trackDaily("shorts_open", {});
    if (!started.current) {
      started.current = true;
      start();
    }
  }, [start]);

  // Leaving scores the half-done set, so XP and the streak count it.
  useEffect(
    () => () => {
      if (open.current) closeSet(open.current).then(refreshProgress, () => {});
    },
    [refreshProgress],
  );

  /** The set is scored and the next one fetched while the student reads the last answer. */
  const prepareNext = useCallback(
    (sessionId: string) => {
      fetching.current = (async () => {
        try {
          await closeSet(sessionId);
          refreshProgress();
          const next = await nextSet();
          open.current = next.sessionId;
          setUpcoming(next);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Couldn't get more questions.");
        } finally {
          fetching.current = null;
        }
      })();
    },
    [refreshProgress],
  );

  const settle = (answer: Answered) => {
    if (!set) return;
    const nextAnswers = answers.map((a, i) => (i === index ? answer : a));
    setAnswers(nextAnswers);
    if (nextAnswers.every(Boolean)) prepareNext(set.sessionId);
  };

  const pick = async (key: OptionKey) => {
    if (!set || busy) return;
    const question = set.questions[index].question;
    setPending(key);
    setBusy(true);
    try {
      const { reveal } = await data.saveAnswer(set.sessionId, question.id, key);
      if (!reveal) throw new Error("no answer came back");
      const count = today.answered + 1;
      setToday({ ...today, answered: count, right: today.right + (reveal.correctOption === key ? 1 : 0) });
      const seen = `jp:shorts:milestone:${localDay()}:${count}`;
      if (MILESTONES.includes(count) && !read(seen)) {
        write(seen, "1");
        milestone.current = count;
      }
      settle({ picked: key, reveal });
    } catch {
      toast.error("Couldn't save your answer. Check your connection and tap it again.");
    } finally {
      setPending(null);
      setBusy(false);
    }
  };

  const skip = async () => {
    if (!set || busy) return;
    setBusy(true);
    try {
      settle({ picked: null, reveal: await skipQuestion(set.sessionId, set.questions[index].question.id) });
    } catch {
      toast.error("Couldn't skip. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const advance = () => {
    if (!set) return;
    setSheet(null);
    if (milestone.current) {
      setCards([{ type: "milestone", count: milestone.current }]);
      milestone.current = null;
    }
    if (index + 1 < set.questions.length) return setIndex(index + 1);
    premiumDue.current = countSet() >= 2;
    setDone(true);
  };

  const goOn = () => {
    // The Premium card comes after the 2nd set, once a day, and never during the free days.
    if (premiumDue.current && free && read(PROMPT_DAY) !== localDay()) {
      premiumDue.current = false;
      write(PROMPT_DAY, localDay());
      return setCards([{ type: "premium" }]);
    }
    if (upcoming) return show(upcoming);
    // Still on its way: the button says so. If it failed, ask again.
    if (fetching.current) return;
    setSet(null);
    setDone(false);
    start();
  };

  const save = async () => {
    const id = set!.questions[index].question.id;
    const flip = () => setSaved((s) => s.map((v, i) => (i === index ? !v : v)));
    flip();
    try {
      await toggleSaved(id);
    } catch (e) {
      flip();
      toast.error(e instanceof Error ? e.message : "Couldn't save it.");
    }
  };

  const report = () => {
    data.reportQuestion(set!.questions[index].question.id).then(
      () => toast.success("Thanks. We'll check this question."),
      (e: Error) => toast.error(e.message),
    );
  };

  const leave = () => (window.history.length > 1 ? router.back() : router.push("/practice"));

  const item = set?.questions[index];
  const card = cards[0];
  const subjectId = card?.type === "repeats" ? card.subjectId : (set?.subjectId ?? "");
  const answeredToday = today.answered > 0;
  // The saved streak catches up when the set closes, so today is added here until then.
  const streak = progress.lastPracticeDay === dayKey() || !answeredToday ? liveStreak(progress) : liveStreak(progress) + 1;
  const marks = [0, 1, 2, 3, 4].map((i) => {
    const a = answers[i];
    return !a ? "rgb(255 255 255 / 0.2)" : a.picked === null ? "#FBBF24" : a.picked === a.reveal.correctOption ? "#22C55E" : "#F87171";
  });

  return (
    <div className="relative mx-auto flex h-full w-full max-w-md flex-col overflow-hidden text-white" style={{ background: SHORTS_BG[subjectId] ?? "#14532D" }}>
      <div aria-hidden className="shorts-dots absolute inset-0" />
      <header className="relative shrink-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div aria-hidden className="grid grid-cols-5 gap-1">
          {marks.map((color, i) => (
            <span key={i} className="h-[7px] rounded-full" style={{ background: color }} />
          ))}
        </div>
        <div className="mt-1.5 flex items-center justify-between">
          <button type="button" onClick={leave} aria-label="Leave Shorts" className="grid size-11 place-items-center rounded-xl">
            <ChevronLeft className="size-7" aria-hidden />
          </button>
          <p className="font-display text-lg font-semibold">Shorts</p>
          <span aria-label={`${streak} day streak`} className="inline-flex h-[2.125rem] min-w-11 items-center justify-center gap-1 rounded-full bg-[#FFEDD5] px-2.5 font-display text-[0.9375rem] font-semibold text-[#17231C]">
            <Flame className="size-4 fill-[#EA580C] text-[#EA580C]" aria-hidden />
            {streak}
          </span>
        </div>
      </header>

      {card?.type === "milestone" ? (
        <MilestoneCard
          key="milestone"
          count={card.count}
          right={today.right}
          moreThanYesterday={today.answered - today.yesterday}
          streak={streak}
          target={Object.values(profile?.subjectTargets ?? {}).reduce((sum: number, n) => sum + (Number(n) || 0), 0)}
          onContinue={() => setCards((c) => c.slice(1))}
        />
      ) : card?.type === "premium" ? (
        <PremiumCard
          onContinue={() => {
            setCards([]);
            goOn();
          }}
        />
      ) : card?.type === "repeats" ? (
        <RepeatsCard subjectId={card.subjectId} onContinue={() => setCards((c) => c.slice(1))} />
      ) : done && set ? (
        <SetDoneCard
          right={answers.filter((a) => a && a.picked === a.reveal.correctOption).length}
          total={set.questions.length}
          subjectId={set.subjectId}
          nextSubjectId={upcoming?.subjectId ?? null}
          loading={!upcoming && !error}
          onContinue={goOn}
        />
      ) : item && set ? (
        <div key={`${set.sessionId}:${index}`} className="shorts-in relative flex min-h-0 flex-1 flex-col">
          <QuestionSlide
            question={item.question}
            why={item.why}
            saved={saved[index]}
            answer={answers[index]}
            pending={pending}
            busy={busy}
            onPick={pick}
            onSkip={skip}
            onContinue={advance}
            onExplain={() => setSheet("explain")}
            onSave={save}
            onShare={() => setSheet("share")}
            onReport={report}
          />
        </div>
      ) : (
        <div className="relative grid flex-1 place-items-center px-6 text-center">
          {error ? (
            <div className="w-full space-y-4">
              <p role="alert" className="font-semibold">
                {error}
              </p>
              <button type="button" onClick={start} className={chunky("gold")}>
                Try again
              </button>
            </div>
          ) : (
            <p role="status" className="font-display text-xl font-semibold">
              Getting your questions…
            </p>
          )}
        </div>
      )}

      {sheet === "explain" && item && answers[index] ? (
        <Sheet title="Explanation" onClose={() => setSheet(null)}>
          {answers[index].reveal.solution ? (
            <SolutionView solution={answers[index].reveal.solution} selected={answers[index].picked} />
          ) : (
            <p>The answer is {answers[index].reveal.correctOption}.</p>
          )}
        </Sheet>
      ) : null}
      {sheet === "share" && item ? <ShareSheet question={item.question} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}
