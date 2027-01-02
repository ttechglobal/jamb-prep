"use client";

import { ChevronLeft, Flag, Flame } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SolutionView } from "@/components/content/solution-view";
import { MilestoneCard, PremiumCard, RepeatsCard, SetDoneCard } from "@/components/shorts/cards";
import { GameBreak } from "@/components/shorts/game-break";
import { Sheet, chunky } from "@/components/shorts/parts";
import { QuestionSlide, type Answered } from "@/components/shorts/question-slide";
import { ShareSheet } from "@/components/shorts/share-sheet";
import { useGames } from "@/hooks/use-games";
import { trackDaily } from "@/lib/analytics";
import { useAppState } from "@/lib/app-state";
import { SUBJECTS } from "@/lib/catalog";
import { data } from "@/lib/data";
import { dayKey, liveStreak } from "@/lib/game/rules";
import type { ExlGame } from "@/lib/games/types";
import { isPremium } from "@/lib/premium";
import { pickGame, SETS_PER_BREAK } from "@/lib/shorts/games";
import { closeSet, nextSet, SHORTS_BG, ShortsError, skipQuestion, type ShortsSet } from "@/lib/shorts/client";
import { dayKey as localDay } from "@/lib/study/focus-log";
import type { OptionKey } from "@/lib/types";
import { cn } from "@/lib/utils";

const MILESTONES = [10, 20, 50];
/** How far a finger travels before it means "another subject" rather than a tap or a scroll. */
const SWIPE_PX = 70;
/** The same key the Premium popup reads, so a student is asked once a day, not twice. */
const PROMPT_DAY = "jp:premium-prompt-day";
/** Whether the last visit opened on a game or a question: they take turns. */
const OPENED_WITH = "jp:shorts:opened-with";

/** A set of this subject, such as the one after its game. If it has none to give, the app chooses. */
const fetchSet = (subjectId?: string) => (subjectId ? nextSet(subjectId).catch(() => nextSet()) : nextSet());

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

  /** The game on screen, over the questions. */
  const [playing, setPlaying] = useState<ExlGame | null>(null);
  /** False until it is known whether this visit opens on a game. */
  const [opened, setOpened] = useState(false);
  const games = useGames();
  const catalogue = games.data;
  /** Sets finished since the last game. */
  const sinceBreak = useRef(0);
  /** The game that follows the set just finished. The set being fetched behind it is of its subject. */
  const [nextGame, setNextGame] = useState<ExlGame | null>(null);

  const open = useRef<string | null>(null);
  const started = useRef(false);
  const fetching = useRef<Promise<void> | null>(null);
  /** Earned by an answer, and shown only after Continue so the result is seen first. */
  const milestone = useRef<number | null>(null);
  const premiumDue = useRef(false);
  /** Subjects swiped away from, so swiping down goes back the way the student came. */
  const history = useRef<string[]>([]);
  const switching = useRef(false);
  const touch = useRef<{ x: number; y: number; top: boolean; bottom: boolean } | null>(null);
  /** Which way the last swipe went, so the new question comes in from that side. */
  const [way, setWay] = useState<"up" | "down" | null>(null);

  const show = useCallback(
    (next: ShortsSet) => {
      open.current = next.sessionId;
      setSet(next);
      setUpcoming(null);
      setIndex(0);
      setAnswers(next.questions.map(() => null));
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

  const start = useCallback((subjectId?: string) => {
    setError(null);
    fetchSet(subjectId).then(
      (next) => {
        setToday(next.today);
        show(next);
      },
      (e: ShortsError) => setError(e.message),
    );
  }, [show]);

  useEffect(() => trackDaily("shorts_open", {}), []);

  /** Starts the visit, once: on a game with its subject's questions behind it, or straight on a question. */
  const begin = useCallback(
    (game: ExlGame | null) => {
      if (started.current) return;
      started.current = true;
      write(OPENED_WITH, game ? "game" : "questions");
      if (game) setPlaying(game);
      setOpened(true);
      start(game?.subject);
    },
    [start],
  );

  // A visit that opens on a game waits a moment for the games list. Without it, the questions come straight up.
  useEffect(() => {
    if (opened) return;
    const wanted = navigator.onLine && !games.failed && read(OPENED_WITH) !== "game";
    if (wanted && (!catalogue || !profile)) return;
    const decide = setTimeout(() => begin(wanted ? pickGame(catalogue!.games, profile!.subjectIds, !free) : null));
    return () => clearTimeout(decide);
  }, [opened, catalogue, games.failed, profile, free, begin]);
  useEffect(() => {
    const giveUp = setTimeout(() => begin(null), 3000);
    return () => clearTimeout(giveUp);
  }, [begin]);

  // Leaving scores the half-done set, so XP and the streak count it.
  useEffect(
    () => () => {
      if (open.current) closeSet(open.current).then(refreshProgress, () => {});
    },
    [refreshProgress],
  );

  /** The set is scored and the next one fetched while the student reads the last answer. */
  const prepareNext = useCallback(
    (sessionId: string, subjectId?: string) => {
      fetching.current = (async () => {
        try {
          await closeSet(sessionId);
          refreshProgress();
          const next = await fetchSet(subjectId);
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

  /** Up goes to the student's next subject, down back to the one before. */
  const changeSubject = async (direction: "up" | "down") => {
    if (!set || busy || switching.current) return;
    const mine = profile?.subjectIds.length ? profile.subjectIds : ["english", "physics", "chemistry", "biology"];
    const order = SUBJECTS.map((s) => s.id).filter((id) => mine.includes(id));
    const at = order.indexOf(set.subjectId);
    const back = direction === "down" ? history.current.pop() : undefined;
    const target = back ?? order[(at + (direction === "up" ? 1 : order.length - 1)) % order.length];
    if (!target || target === set.subjectId) return;
    if (direction === "up") history.current.push(set.subjectId);

    switching.current = true;
    setNextGame(null);
    setSheet(null);
    setWay(direction);
    setSet(null);
    setDone(false);
    setError(null);
    try {
      // A set being fetched in the background finishes first, or the two would trip over each other.
      await fetching.current;
      // Asking for a set closes the one left behind, so what was answered in it still counts.
      show(await nextSet(target));
      refreshProgress();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't get more questions.");
    } finally {
      switching.current = false;
    }
  };

  const touchStart = (e: React.TouchEvent) => {
    const scroll = e.currentTarget.querySelector("[data-scroll]");
    touch.current =
      e.touches.length === 1 && scroll
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY, top: scroll.scrollTop <= 0, bottom: scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 2 }
        : null;
  };

  // A long question scrolls first: the swipe only counts when it started with nothing left to scroll that way.
  const touchEnd = (e: React.TouchEvent) => {
    const from = touch.current;
    touch.current = null;
    if (!from) return;
    const dx = e.changedTouches[0].clientX - from.x;
    const dy = e.changedTouches[0].clientY - from.y;
    if (Math.abs(dy) < SWIPE_PX || Math.abs(dy) < Math.abs(dx) * 1.5) return;
    if (dy < 0 && from.bottom) void changeSubject("up");
    else if (dy > 0 && from.top) void changeSubject("down");
  };

  // Pulling down must not reload the page while Shorts is open.
  useEffect(() => {
    const roots = [document.documentElement, document.body];
    roots.forEach((el) => (el.style.overscrollBehaviorY = "none"));
    return () => roots.forEach((el) => (el.style.overscrollBehaviorY = ""));
  }, []);

  const settle = (answer: Answered) => {
    if (!set) return;
    const nextAnswers = answers.map((a, i) => (i === index ? answer : a));
    setAnswers(nextAnswers);
    if (!nextAnswers.every(Boolean)) return;
    // A game after every few sets. It is chosen now, so the set fetched behind it is of its subject.
    const due = sinceBreak.current + 1 >= SETS_PER_BREAK && navigator.onLine && catalogue;
    const game = due ? pickGame(catalogue.games, profile?.subjectIds ?? [], !free, set.subjectId) : null;
    setNextGame(game);
    prepareNext(set.sessionId, game?.subject);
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
    setWay(null);
    if (milestone.current) {
      setCards([{ type: "milestone", count: milestone.current }]);
      milestone.current = null;
    }
    if (index + 1 < set.questions.length) return setIndex(index + 1);
    premiumDue.current = countSet() >= 2;
    sinceBreak.current += 1;
    setDone(true);
  };

  const goOn = () => {
    // The Premium card comes after the 2nd set (before any game), once a day, and never during the free days.
    if (premiumDue.current && free && navigator.onLine && read(PROMPT_DAY) !== localDay()) {
      premiumDue.current = false;
      write(PROMPT_DAY, localDay());
      return setCards([{ type: "premium" }]);
    }
    if (nextGame && navigator.onLine) {
      sinceBreak.current = 0;
      setNextGame(null);
      return setPlaying(nextGame);
    }
    nextScreen();
  };

  const nextScreen = () => {
    if (upcoming) return show(upcoming);
    // Still on its way: the button says so. If it failed, ask again.
    if (fetching.current) return;
    setSet(null);
    setDone(false);
    start();
  };

  const report = () => {
    if (!navigator.onLine) return void toast("Connect to the internet to report a question.");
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
          {/* The subject is the title: nothing else about it takes room above the question. */}
          <p className="min-w-0 flex-1 truncate text-center font-display text-lg font-semibold">{SUBJECTS.find((s) => s.id === subjectId)?.shortName ?? "Shorts"}</p>
          {item && !card && !done ? (
            <button type="button" onClick={report} aria-label="Report this question" className="grid size-9 place-items-center rounded-lg opacity-75">
              <Flag className="size-[1.1875rem]" aria-hidden />
            </button>
          ) : (
            <span className="size-9" />
          )}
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
          game={!!nextGame}
          onContinue={goOn}
        />
      ) : item && set ? (
        <div
          key={`${set.sessionId}:${index}`}
          onTouchStart={touchStart}
          onTouchEnd={touchEnd}
          className={cn("relative flex min-h-0 flex-1 flex-col", index === 0 && way === "up" ? "shorts-up" : index === 0 && way === "down" ? "shorts-down" : "shorts-in")}
        >
          <QuestionSlide
            question={item.question}
            answer={answers[index]}
            pending={pending}
            busy={busy}
            onPick={pick}
            onSkip={skip}
            onContinue={advance}
            onExplain={() => setSheet("explain")}
            onShare={() => (navigator.onLine ? setSheet("share") : void toast("Connect to the internet to share."))}
            onChangeSubject={() => changeSubject("up")}
          />
        </div>
      ) : (
        <div className="relative grid flex-1 place-items-center px-6 text-center">
          {error ? (
            <div className="w-full space-y-4">
              <p role="alert" className="font-semibold">
                {error}
              </p>
              <button type="button" onClick={() => start()} className={chunky("gold")}>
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

      {playing ? (
        <GameBreak
          key={playing.id}
          game={playing}
          onLeave={leave}
          onDone={() => {
            setPlaying(null);
            // The opening game goes back to the set waiting behind it; a later one moves on.
            if (done) nextScreen();
          }}
        />
      ) : !opened ? (
        <div className="absolute inset-0 z-30 grid place-items-center" style={{ background: "#14532D" }}>
          <p role="status" className="font-display text-xl font-semibold">
            Getting ready…
          </p>
        </div>
      ) : null}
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
