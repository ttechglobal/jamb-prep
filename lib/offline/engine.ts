/**
 * Rounds made, marked and scored on the device, for when there is no internet. It follows the server's rules:
 * start_session (what may be asked), save_answer (locking) and private.finalise_session (marking). Change them
 * together. Rules: ../jambprep-design/offline-web/SPEC.md.
 */
import type { SharedContext } from "@/lib/content/types";
import { FREE_MOCKS_PER_MONTH, FREE_TOPIC_LIMIT, lagosMonthStartISO } from "@/lib/free-access";
import { QUICK_FIVE_COUNT, UTME_FORMAT } from "@/lib/exam-format";
import { SUBJECTS } from "@/lib/catalog";
import { PremiumRequiredError, SessionClosedError } from "@/lib/data/source";
import { applyResult, emptyProgress } from "@/lib/game/rules";
import { MEDIA_CACHE, savedQuestions, savedSubjects, type SavedQuestion, type SavedSubject } from "@/lib/offline/bank";
import { noteDeviceRound } from "@/lib/offline/route";
import { getRound, listRounds, putRound, type DeviceRound } from "@/lib/offline/rounds";
import { readSaved, storedUserId, writeSaved } from "@/lib/offline/saved";
import { isPremium } from "@/lib/premium";
import type { OptionKey, PlayerProgress, PracticeSession, Profile, QuestionReveal, SessionConfig, SessionResult } from "@/lib/types";

interface Account {
  profile: Profile;
  progress: PlayerProgress;
}

const account = () => readSaved<Account>("account")?.value ?? null;

/** Premium by the saved end date. A phone clock set back does not beat the last time the server answered. */
function premiumNow(subjects: SavedSubject[]) {
  const until = account()?.profile.premiumUntil;
  const lastSeen = Math.max(0, ...subjects.map((s) => s.checkedAt));
  return isPremium(until) && new Date(until!).getTime() > lastSeen;
}

/** The day in Lagos, which is how the server counts a streak. */
const lagosDay = (at: number) => new Date(at + 3_600_000).toISOString().slice(0, 10);

const shuffle = <T>(list: T[]) =>
  list
    .map((v) => [Math.random(), v] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, v]) => v);

async function picturesSaved(q: SavedQuestion, context: SharedContext | null) {
  const names = JSON.stringify([q.stem, q.options, q.instruction, context]).match(/"src":"(?!data:)[^"]+"/g);
  if (!names) return true;
  if (typeof caches === "undefined") return false;
  const cache = await caches.open(MEDIA_CACHE);
  for (const name of names) {
    const src = name.slice(7, -1);
    if (!(await cache.match(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/question-media/${src}`))) return false;
  }
  return true;
}

/** Questions a round may draw from: the free set unless Premium, and only those that can be shown in full. */
export async function available(subjectId: string, topicId: string | null): Promise<{ subject: SavedSubject; questions: SavedQuestion[] } | null> {
  const subjects = await savedSubjects();
  const subject = subjects.find((s) => s.subjectId === subjectId && s.complete);
  if (!subject) return null;
  const premium = premiumNow(subjects);
  const questions = (await savedQuestions(subjectId)).filter((q) => (premium || q.free) && (!topicId || q.topic_id === topicId));
  return { subject, questions };
}

/** Not met lately first. Premium also leans towards the bigger topics, as the server does. */
function order(questions: SavedQuestion[], premium: boolean, count: number) {
  const seen = readSaved<Record<string, number>>("seen")?.value ?? {};
  const size = new Map<string | null, number>();
  for (const q of questions) size.set(q.topic_id, (size.get(q.topic_id) ?? 0) + 1);
  const recent = count >= 40 ? 0 : Date.now() - 14 * 86_400_000;
  return questions
    .map((q) => {
      const last = seen[q.id] ?? 0;
      const weight = premium && q.topic_id ? Math.sqrt(size.get(q.topic_id)!) : 1;
      return { q, first: premium ? Number(last > recent) : last, draw: -Math.log(1 - Math.random()) / weight };
    })
    .sort((a, b) => a.first - b.first || a.draw - b.draw)
    .map((x) => x.q);
}

/** As private.novel_quota: 10 of a mock's 60, else 1 for every 5, at most 2. More only if there is nothing else. */
function novelShare(ordered: SavedQuestion[], count: number, topicId: string | null) {
  if (topicId) return ordered;
  const quota = count >= 40 ? Math.round(count / 6) : Math.min(2, Math.ceil(count / 5));
  const novel = ordered.filter((q) => q.novel);
  return [...novel.slice(0, quota), ...ordered.filter((q) => !q.novel), ...novel.slice(quota)];
}

const NOT_SAVED = "This subject is not saved on your phone yet. Connect to the internet once.";

/** Mocks started this month, as far as this device knows. */
export async function deviceMocks(): Promise<number> {
  const owner = storedUserId();
  if (!owner) return 0;
  const monthStart = Date.parse(lagosMonthStartISO());
  const here = (await listRounds(owner)).filter((r) => r.config.mode === "mock" && r.startedAt >= monthStart).length;
  return here + (readSaved<string>("mock-month")?.value === lagosMonthStartISO() ? 1 : 0);
}

export async function startRound(config: SessionConfig): Promise<PracticeSession> {
  const owner = storedUserId();
  const me = account();
  if (!owner || !me) throw new Error("Connect to the internet to start a round.");
  if (config.planKey || config.unitId || config.unitIds) throw new Error("This round needs internet.");

  const { mode } = config;
  const subjects = await savedSubjects();
  const premium = premiumNow(subjects);
  let subjectIds = config.subjectIds.slice(0, 1);
  let topicId = config.topicId ?? null;
  let durationSec = mode === "timed" || mode === "subject" ? (config.durationSec ?? null) : null;

  if (mode === "mock") {
    if (!premium && (await deviceMocks()) >= FREE_MOCKS_PER_MONTH) throw new PremiumRequiredError();
    const rank = (id: string) => (id === UTME_FORMAT.compulsorySubjectSlug ? -1 : SUBJECTS.findIndex((s) => s.id === id));
    subjectIds = [...me.profile.subjectIds].sort((a, b) => rank(a) - rank(b));
    durationSec = UTME_FORMAT.durationSec;
    topicId = null;
  }
  if (mode === "quick_five") topicId = null;

  if (topicId && !premium) {
    const record = subjects.find((s) => s.subjectId === subjectIds[0]);
    const free = [...(record?.topics ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .slice(0, FREE_TOPIC_LIMIT);
    if (!free.some((t) => t.id === topicId)) throw new PremiumRequiredError();
  }

  const items: DeviceRound["items"] = [];
  for (const subjectId of subjectIds) {
    const want =
      mode === "mock"
        ? subjectId === UTME_FORMAT.compulsorySubjectSlug
          ? UTME_FORMAT.compulsoryQuestionCount
          : UTME_FORMAT.otherQuestionCount
        : mode === "quick_five"
          ? QUICK_FIVE_COUNT
          : config.count;
    const pool = await available(subjectId, topicId);
    if (!pool) throw new Error(NOT_SAVED);

    const picked: SavedQuestion[] = [];
    const stems = new Set<string>();
    for (const q of novelShare(order(pool.questions, premium, want), want, topicId)) {
      if (picked.length === want) break;
      const stem = JSON.stringify([q.stem, q.context_id]);
      if (stems.has(stem) || !(await picturesSaved(q, q.context_id ? (pool.subject.contexts[q.context_id] ?? null) : null))) continue;
      stems.add(stem);
      picked.push(q);
    }
    if (!picked.length) throw new Error("No questions are saved for this selection yet.");
    if (mode === "mock" && picked.length < want) throw new Error("Not enough questions are saved for a mock yet. Connect to the internet.");

    // The novel's questions sit together at the end, as the server puts them.
    for (const q of [...shuffle(picked.filter((x) => !x.novel)), ...shuffle(picked.filter((x) => x.novel))]) {
      const work = q.work_id ? pool.subject.works[q.work_id] : undefined;
      items.push({
        question: {
          id: q.id,
          subjectId,
          topicId: q.topic_id,
          topicName: pool.subject.topics.find((t) => t.id === q.topic_id)?.name ?? null,
          instruction: q.instruction,
          context: q.context_id ? (pool.subject.contexts[q.context_id] ?? null) : null,
          work: work ? { title: work.title, author: work.author, reference: q.work_reference } : null,
          stem: q.stem,
          options: q.options,
        },
        reveal: { questionId: q.id, correctOption: q.correct_option as OptionKey, solution: q.solution },
      });
    }
  }

  const now = Date.now();
  const round: DeviceRound = {
    id: crypto.randomUUID(),
    owner,
    config: {
      mode,
      subjectIds,
      topicId,
      count: items.length,
      durationSec,
      // Set here, as on the server, so a timed round never shows answers as it goes.
      feedback: mode === "quick_five" ? "instant" : mode === "subject" && config.feedback !== "end" ? "instant" : "end",
    },
    startedAt: now,
    deadlineAt: durationSec ? now + durationSec * 1000 : null,
    items,
    answers: {},
    ms: {},
    touchedAt: now,
    result: null,
    sent: false,
  };
  await putRound(round);
  noteDeviceRound(round.id);
  return payload(round);
}

function payload(round: DeviceRound): PracticeSession {
  const reveals: Record<string, QuestionReveal> = {};
  if (round.config.feedback === "instant") {
    for (const { question, reveal } of round.items) if (round.answers[question.id]) reveals[question.id] = reveal;
  }
  return {
    id: round.id,
    config: round.config,
    status: round.result ? "submitted" : "in_progress",
    startedAt: new Date(round.startedAt).toISOString(),
    deadlineAt: round.deadlineAt ? new Date(round.deadlineAt).toISOString() : null,
    questions: round.items.map((x, i) => ({ position: i + 1, question: x.question })),
    answers: round.answers,
    reveals,
  };
}

const over = (round: DeviceRound) => !!round.deadlineAt && round.deadlineAt + 5000 < Date.now();

export async function getDeviceSession(id: string) {
  const round = await getRound(id);
  if (!round) return null;
  if (!round.result && over(round)) await finish(round);
  return payload(round);
}

export async function saveDeviceAnswer(id: string, questionId: string, option: OptionKey): Promise<{ reveal?: QuestionReveal }> {
  const round = await getRound(id);
  if (!round || round.result || over(round)) throw new SessionClosedError();
  const item = round.items.find((x) => x.question.id === questionId);
  if (!item) throw new SessionClosedError();
  const instant = round.config.feedback === "instant";
  // Once revealed, an answer is locked.
  if (!(instant && round.answers[questionId])) {
    const now = Date.now();
    round.answers[questionId] = option;
    round.ms[questionId] = (round.ms[questionId] ?? 0) + Math.min(now - round.touchedAt, 600_000);
    round.touchedAt = now;
    await putRound(round);
  }
  return instant ? { reveal: item.reveal } : {};
}

/** Marks the round and moves the saved XP and streak on, as the server will when it is uploaded. */
export async function finish(round: DeviceRound): Promise<SessionResult> {
  if (round.result) return round.result;
  const at = Math.min(Date.now(), round.deadlineAt ?? Infinity);
  const review = round.items.map(({ question, reveal }) => ({ question, selected: round.answers[question.id] ?? null, reveal }));
  const correct = review.filter((r) => r.selected === r.reveal.correctOption).length;
  const total = review.length;
  const mock = round.config.mode === "mock";
  const bySubject = [...new Set(review.map((r) => r.question.subjectId))].map((subjectId) => {
    const rows = review.filter((r) => r.question.subjectId === subjectId);
    const right = rows.filter((r) => r.selected === r.reveal.correctOption).length;
    return { subjectId, total: rows.length, correct: right, ...(mock ? { scaledScore: Math.round((right * UTME_FORMAT.maxPerSubject) / rows.length) } : {}) };
  });
  const result: SessionResult = {
    sessionId: round.id,
    config: round.config,
    total,
    answered: review.filter((r) => r.selected).length,
    correct,
    accuracy: total ? Math.round((correct * 100) / total) : 0,
    durationSec: Math.max(0, Math.round((at - round.startedAt) / 1000)),
    bySubject,
    utmeScore: mock ? bySubject.reduce((sum, s) => sum + (s.scaledScore ?? 0), 0) : undefined,
    review,
  };

  const me = account();
  const { progress, reward } = applyResult(me?.progress ?? emptyProgress(), result, lagosDay(at));
  result.reward = reward;
  round.result = result;
  round.submittedAt = at;
  await putRound(round);

  if (me) writeSaved("account", { ...readSaved<object>("account")!.value, progress });
  const seen = readSaved<Record<string, number>>("seen")?.value ?? {};
  for (const r of review) if (r.selected) seen[r.question.id] = at;
  writeSaved("seen", seen);
  return result;
}

export const deviceProgress = () => account()?.progress ?? emptyProgress();
