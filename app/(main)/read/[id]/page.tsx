"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Loader2, Lock, X, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KeypointsReader } from "@/components/read/keypoints-reader";
import { LessonBlocks } from "@/components/read/lesson-blocks";
import { StudyTimePrompt } from "@/components/study/study-time-prompt";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useFreePlanTopics } from "@/hooks/use-plan";
import { usePremium } from "@/hooks/use-premium";
import { useReadData } from "@/hooks/use-read-data";
import { useStartSession } from "@/hooks/use-start-session";
import { trackOnce } from "@/lib/analytics";
import { invalidate } from "@/lib/cache";
import { isLessonLocked, locateLesson } from "@/lib/read/next";
import { stillRunningNote, useStudyTimer } from "@/lib/study/session";
import { data } from "@/lib/data";
import { subjectPractice } from "@/lib/engine/presets";
import { useAppState } from "@/lib/app-state";
import { awardRead, getReadContent, getReadLesson, prefetchLesson } from "@/lib/read/client";
import type { KPLesson } from "@/lib/read/keypoints";
import { READ_XP } from "@/lib/read/xp";
import { cn } from "@/lib/utils";
import { matchTopic } from "@/lib/read/match";
import { setLastRead } from "@/lib/read/last";
import { useLessonStop } from "@/lib/read/track";
import type { ReadLesson } from "@/lib/read/types";
import { shortTitle } from "@/lib/read/title";

export default function ReaderPage() {
  const { id } = useParams<{ id: string }>();
  const { start, starting } = useStartSession();
  const [lesson, setLesson] = useState<ReadLesson | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [topic, setTopic] = useState<{ id: string; name: string } | null | undefined>(undefined);
  const [step, setStep] = useState(0);
  const premium = usePremium();
  // A free account reads the first three topics of each subject, plus the topics of its free plan weeks.
  const { catalogue } = useReadData();

  useEffect(() => {
    let live = true;
    getReadLesson(id)
      .then(async (l) => {
        if (!live) return;
        setLesson(l);
        if (l) setLastRead({ id: l.id, title: l.title, topic: l.topicTitle, subjectSlug: l.subjectSlug });
        if (l?.subjectId) {
          const topics = await data.listTopics(l.subjectId).catch(() => []);
          if (live) setTopic(matchTopic(topics, [l.topicTitle, l.groupTitle, l.title]));
        } else {
          setTopic(null);
        }
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [id]);

  const outside = !!lesson && !premium && !!catalogue && isLessonLocked(catalogue, lesson.id, premium);
  const planOpen = useFreePlanTopics(outside);
  const onPlan = !!topic && !!planOpen?.has(topic.name);
  const checking = outside && (planOpen === null || topic === undefined);

  if (failed) return <Notice>Couldn&apos;t load this lesson. Check your connection and try again.</Notice>;
  if (lesson === null) return <Notice>This lesson isn&apos;t available any more.</Notice>;
  if (lesson && outside && !checking && !onPlan) {
    return (
      <div className="mx-auto max-w-md pt-16 text-center">
        <span aria-hidden className="mx-auto grid size-16 place-items-center rounded-full bg-gold text-gold-ink">
          <Lock className="size-7" strokeWidth={2.4} />
        </span>
        <h1 className="mt-4 text-2xl font-semibold">This lesson is on Premium</h1>
        <Link href="/upgrade" className="mt-5 flex h-13 items-center justify-center rounded-2xl border-b-4 border-gold-edge bg-gold font-display text-lg font-semibold text-gold-ink">
          Subscribe
        </Link>
        <Link href="/read" className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
          Back to Read
        </Link>
      </div>
    );
  }
  // Until the list is here a free student's lesson could be a locked one, so wait for it rather than flash the lesson.
  if (lesson === undefined || (lesson && !premium && catalogue === null) || checking) {
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (lesson.format === "embed") {
    return (
      <>
        <LessonOpened key={`seen-${lesson.id}`} lesson={lesson} />
        <LessonScreen key={lesson.id} lesson={lesson} topicId={topic?.id ?? null} />
      </>
    );
  }

  const sections = lesson.sections;
  const last = step === sections.length - 1;
  const current = sections[step];
  const practise = () => lesson.subjectId && start(subjectPractice(lesson.subjectId, topic?.id ?? null, 10));

  return (
    <div className="mx-auto max-w-2xl">
      <LessonOpened key={lesson.id} lesson={lesson} />
      <PartsReached key={`parts-${lesson.id}`} lesson={lesson} step={step} />
      <Link href="/read" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> All notes
      </Link>
      <p className="mt-1 font-display text-xs font-semibold tracking-wide text-sky">{lesson.topicTitle.toUpperCase()}</p>
      <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">{lesson.title}</h1>

      {current ? (
        <>
          <div
            role="progressbar"
            aria-label="Progress through the lesson"
            aria-valuemin={1}
            aria-valuemax={sections.length}
            aria-valuenow={step + 1}
            className="mt-4 h-2.5 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${((step + 1) / sections.length) * 100}%` }} />
          </div>
          <p className="mt-1.5 text-xs font-medium text-muted-foreground">
            Part {step + 1} of {sections.length}
          </p>

          <h2 className="mt-4 text-2xl font-semibold leading-tight">{current.title}</h2>
          <div className="mt-3">
            <LessonBlocks blocks={current.blocks} />
          </div>
        </>
      ) : (
        <p className="mt-4 text-muted-foreground">This lesson has no notes yet.</p>
      )}

      <div className="sticky bottom-20 z-10 mt-6 flex gap-2 rounded-2xl border-2 bg-background/95 p-2 backdrop-blur sm:bottom-4">
        <Button variant="outline" size="xl" aria-label="Previous part" disabled={step === 0} onClick={() => setStep(step - 1)} className="w-14 shrink-0 px-0">
          <ChevronLeft aria-hidden />
        </Button>
        {last || !current ? (
          <Button size="xl" variant="gold" className="flex-1" disabled={starting || !lesson.subjectId} onClick={practise}>
            {starting ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {topic ? "Practise this topic" : "Practise this subject"}
          </Button>
        ) : (
          <Button size="xl" className="flex-1" onClick={() => setStep(step + 1)}>
            Next <ChevronRight aria-hidden />
          </Button>
        )}
      </div>
      {!last && current && lesson.subjectId ? (
        <button
          type="button"
          onClick={practise}
          disabled={starting}
          className="mx-auto mt-3 block min-h-11 px-3 text-sm font-semibold text-primary hover:underline"
        >
          {topic ? "Skip to practice on this topic" : "Skip to practice"}
        </button>
      ) : null}
    </div>
  );
}

/** Counts a lesson as opened, once per visit to the site. Only rendered when the student can actually read it. */
function LessonOpened({ lesson }: { lesson: ReadLesson }) {
  const { id, subjectSlug, title } = lesson;
  useEffect(() => {
    trackOnce("lesson_open", { lesson: id, subject: subjectSlug, title: title.slice(0, 80) }, `lesson_open:${id}`);
  }, [id, subjectSlug, title]);
  return null;
}

/** For the lesson shown part by part: how far the student has got is the part they are on. */
function PartsReached({ lesson, step }: { lesson: ReadLesson; step: number }) {
  const reach = useLessonStop(lesson);
  const total = lesson.sections.length;
  useEffect(() => {
    if (total > 0) reach((step + 1) / total);
  }, [reach, step, total]);
  return null;
}

/** Marks a lesson finished once and asks the server for the XP (20 the first time, nothing after). */
function useFinish(lessonId: string) {
  const { isGuest, progress, setProgress } = useAppState();
  const [done, setDone] = useState(false);
  const [award, setAward] = useState<{ awarded: number } | null>(null);
  const finished = useRef(false);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    setDone(true);
    if (isGuest) return;
    awardRead(lessonId).then((r) => {
      invalidate("user:read-done");
      if (!r) return;
      setAward(r);
      if (r.awarded > 0) setProgress({ ...progress, xp: progress.xp + r.awarded });
    });
  }, [lessonId, isGuest, progress, setProgress]);

  return { done, award, finish };
}

/**
 * A Read & Learn lesson. The content comes as plain data and is shown in this app's own look; if a lesson has no
 * data we can show (a newer format), EXL's own page is used in a frame instead.
 */
function LessonScreen({ lesson, topicId }: { lesson: ReadLesson; topicId: string | null }) {
  const [content, setContent] = useState<KPLesson | null | undefined>(undefined);
  const [frac, setFrac] = useState(0);
  const { done, award, finish } = useFinish(lesson.id);
  const reach = useLessonStop(lesson);
  useEffect(() => reach(done ? 1 : frac), [reach, done, frac]);

  useEffect(() => {
    let live = true;
    getReadContent(lesson.id)
      .then((c) => live && setContent(c))
      .catch(() => live && setContent(null));
    return () => {
      live = false;
    };
  }, [lesson.id]);

  const onProgress = useCallback((f: number) => setFrac(f), []);
  const onFrame = useCallback((f: number) => setFrac((cur) => Math.max(cur, f)), []);

  return (
    <ReaderShell lesson={lesson} topicId={topicId} frac={done ? 1 : frac} done={done} award={award}>
      {content === undefined ? (
        <div className="min-w-0 flex-1 space-y-3 px-4 pt-3" aria-busy="true" aria-label="Loading the lesson">
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : content ? (
        <KeypointsReader key={lesson.id} lesson={content} finished={done} onProgress={onProgress} onFinish={finish} />
      ) : (
        <EmbedFrame lesson={lesson} onProgress={onFrame} onFinish={finish} />
      )}
    </ReaderShell>
  );
}

/** EXL's own lesson page in a sandboxed frame. It tells us where the student is and when they reach the end. */
function EmbedFrame({ lesson, onProgress, onFinish }: { lesson: ReadLesson; onProgress: (f: number) => void; onFinish: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.source !== frame.current?.contentWindow) return;
      const m = e.data as { source?: string; type?: string; section?: number; sections?: number };
      if (m?.source !== "exl-lesson") return;
      if (typeof m.section === "number" && typeof m.sections === "number" && m.sections > 0) {
        onProgress(Math.min(1, Math.max(0, (m.section - 1) / m.sections)));
      }
      if (m.type === "complete" || m.type === "finish") onFinish();
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onProgress, onFinish]);

  return (
    <iframe
      ref={frame}
      title={lesson.title}
      src={`/api/read/embed/${lesson.id}`}
      // No sandbox attribute: the page itself arrives with a CSP sandbox header (scripts only, no access to this app).
      className="min-h-0 min-w-0 flex-1 border-0 bg-background"
    />
  );
}

/**
 * A lesson on its own full screen, like a game round: a close button, a progress bar that fills as the student moves
 * through the lesson, XP at the end, and on a desktop the topic's other lessons beside it.
 */
function ReaderShell({
  lesson,
  topicId,
  frac,
  done,
  award,
  children,
}: {
  lesson: ReadLesson;
  topicId: string | null;
  frac: number;
  done: boolean;
  award: { awarded: number } | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { start, starting } = useStartSession();
  const { isGuest } = useAppState();
  const studyTimer = useStudyTimer();
  const runningNote = stillRunningNote(studyTimer);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const { catalogue, done: readIds } = useReadData();
  const where = useMemo(() => (catalogue ? locateLesson(catalogue, lesson.id) : null), [catalogue, lesson.id]);
  // The lesson just finished counts as read straight away, before the saved list catches up.
  const isRead = (id: string) => readIds.has(id) || (done && id === lesson.id);

  // Back to wherever the student came from, usually their study path.
  const leave = () => (window.history.length > 1 ? router.back() : router.push("/read"));
  const practise = () => lesson.subjectId && start(subjectPractice(lesson.subjectId, topicId, 10));
  const pct = Math.round(frac * 100);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <StudyTimePrompt className="z-[60]" />
      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Your timer is still running</AlertDialogTitle>
            <AlertDialogDescription>{runningNote} Keep reading, you are partway through this lesson.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel size="lg">Keep studying</AlertDialogCancel>
            <Button size="lg" variant="destructive" onClick={leave}>
              Leave
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <header className="mx-auto flex w-full max-w-5xl items-center gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <button
          type="button"
          onClick={() => (runningNote && !done ? setConfirmLeave(true) : leave())}
          aria-label="Close the lesson"
          className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X className="size-6" aria-hidden />
        </button>
        <div
          role="progressbar"
          aria-label="Progress through the lesson"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="h-4 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
        >
          <div
            className={cn("h-full rounded-full transition-[width,background-color] duration-500", done ? "bg-gold" : "bg-primary")}
            style={{ width: `${Math.max(pct, 4)}%` }}
          />
        </div>
        <span
          className={cn(
            "inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 font-display text-sm font-semibold",
            done ? "bg-gold text-gold-ink" : "bg-gold-soft text-gold-ink",
          )}
        >
          <Zap className="size-4 fill-gold text-gold-edge" aria-hidden />
          {READ_XP} XP
        </span>
      </header>

      <div className="mx-auto w-full max-w-5xl px-4 pb-1">
        {lesson.topicTitle ? <p className="truncate font-display text-xs font-semibold tracking-wide text-sky">{lesson.topicTitle.toUpperCase()}</p> : null}
        <h1 className="truncate font-display text-xl leading-tight font-semibold lg:text-2xl">{lesson.title}</h1>
      </div>

      <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 gap-5 lg:px-3">
        {children}

        {/* On a desktop, the topic's lessons sit beside the lesson so the student can see where they are. */}
        {where ? (
          <nav aria-label="In this topic" className="hidden w-64 shrink-0 self-start lg:block">
            <div className="game-card p-3">
              <h2 className="px-1 font-display text-[0.95rem] font-semibold">In this topic</h2>
              <ol className="mt-1">
                {where.topic.lessons.map((l) => {
                  const current = l.id === lesson.id;
                  const read = isRead(l.id);
                  return (
                    <li key={l.id}>
                      <Link
                        href={`/read/${l.id}`}
                        replace
                        aria-current={current ? "page" : undefined}
                        className={cn("flex items-center gap-2.5 rounded-lg px-1.5 py-2 text-sm transition-colors hover:bg-muted", current && "bg-gold-soft")}
                      >
                        <span
                          aria-hidden
                          className={cn("size-3.5 shrink-0 rounded-full border-[3px]", read ? "border-primary bg-primary" : current ? "border-gold bg-gold" : "border-border bg-card")}
                        />
                        <span className={cn("min-w-0 flex-1 leading-tight", current ? "font-bold" : "font-semibold text-muted-foreground")}>{shortTitle(l.title)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </div>
          </nav>
        ) : null}
      </div>

      {done ? (
        <div className="mx-auto w-full max-w-3xl px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="game-card p-4 text-center">
            <p className="font-display text-2xl font-semibold">Lesson complete</p>
            {!isGuest && award !== null && award.awarded > 0 ? (
              <p className="mx-auto mt-2 inline-flex items-center gap-1.5 rounded-full bg-gold-soft px-4 py-1.5 font-display text-xl font-semibold text-gold-ink">
                <Zap className="size-5 fill-gold text-gold-edge" aria-hidden />+{award.awarded} XP
              </p>
            ) : (
              <p className="mt-0.5 text-sm text-muted-foreground">
                {isGuest ? "Create an account to earn XP for reading." : award === null ? "Adding your XP…" : "You have already earned XP for this one."}
              </p>
            )}

            {where?.next ? (
              <Link
                href={`/read/${where.next.id}`}
                replace
                onPointerEnter={() => prefetchLesson(where.next!.id, where.next!.format)}
                className="mt-3 flex items-center gap-3 rounded-2xl bg-secondary px-3.5 py-2.5 text-left transition active:translate-y-0.5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold tracking-wide text-primary">NEXT LESSON</span>
                  <span className="block truncate font-display text-base font-semibold">{shortTitle(where.next.title)}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-primary" aria-hidden />
              </Link>
            ) : where ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-2xl bg-secondary px-3.5 py-2.5 text-sm font-semibold text-secondary-foreground">
                <Check className="size-4" strokeWidth={3} aria-hidden /> Topic finished
              </p>
            ) : null}

            <div className="mt-3 flex flex-col gap-2 sm:flex-row-reverse">
              {lesson.subjectId ? (
                <Button size="xl" variant="gold" className="flex-1" disabled={starting} onClick={practise}>
                  {starting ? <Loader2 className="animate-spin" aria-hidden /> : null}
                  {topicId ? "Practise this topic" : "Practise this subject"}
                </Button>
              ) : null}
              <Button size="xl" variant="outline" className="flex-1" onClick={() => (where ? router.push(`/read/subject/${where.subject.slug}`) : leave())}>
                Back to topics
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md pt-10 text-center">
      <p className="text-muted-foreground">{children}</p>
      <Link href="/read" className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
        Back to all notes
      </Link>
    </div>
  );
}
