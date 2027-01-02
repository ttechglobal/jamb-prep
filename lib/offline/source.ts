/**
 * The data source the app uses: the server, and the device when there is no internet. Online nothing changes.
 * A round is made on the device only when the phone is offline or the server does not answer, and that round
 * then stays on the device until it is uploaded.
 */
import { NetworkError, type DataSource } from "@/lib/data/source";
import { lagosMonthStartISO } from "@/lib/free-access";
import { adopt } from "@/lib/offline/adopt";
import { available, deviceProgress, finish, getDeviceSession, saveDeviceAnswer, startRound } from "@/lib/offline/engine";
import { isDeviceRound } from "@/lib/offline/route";
import { getRound } from "@/lib/offline/rounds";
import { storedMember, writeSaved } from "@/lib/offline/saved";
import { sendRounds } from "@/lib/offline/upload";
import { savedSubjects } from "@/lib/offline/bank";
import type { PracticeSession, SessionConfig } from "@/lib/types";

/** How long a start may take before the saved questions are used instead. A mock is a bigger thing to lose. */
const PATIENCE = 6000;
const MOCK_PATIENCE = 15_000;
/** An answer or a submit in a round already running. */
const ROUND_PATIENCE = 10_000;

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new NetworkError()), ms);
  });
  return Promise.race([work, slow]).finally(() => clearTimeout(timer));
}

async function canStartHere(config: SessionConfig) {
  if (!storedMember() || typeof indexedDB === "undefined") return false;
  const saved = await savedSubjects().catch(() => []);
  return config.mode === "mock" ? saved.length > 0 : saved.some((s) => s.subjectId === config.subjectIds[0] && s.complete);
}

/** Server rounds open in this tab, with their answers so far, in case one has to move to the device. */
const open = new Map<string, PracticeSession>();
export const remember = (session: PracticeSession) => void open.set(session.id, session);

export function withDevice(server: DataSource): DataSource {
  const keep = (session: PracticeSession) => {
    open.set(session.id, session);
    return session;
  };

  /** Asks the server, or with no connection moves the round to the device. Null means it moved. */
  async function orMove<T>(id: string, call: () => Promise<T>): Promise<{ answer: T } | null> {
    const session = open.get(id);
    const move = async () => (session && storedMember() ? adopt(session).catch(() => false) : false);
    if (!navigator.onLine && (await move())) return null;
    try {
      return { answer: await (session ? within(ROUND_PATIENCE, call()) : call()) };
    } catch (err) {
      if (err instanceof NetworkError && (await move())) return null;
      throw err;
    }
  }

  return {
    ...server,

    async startSession(config) {
      if (!navigator.onLine) return startRound(config);
      try {
        const session = await within(config.mode === "mock" ? MOCK_PATIENCE : PATIENCE, server.startSession(config));
        // So a free student's one mock of the month is known offline too.
        if (config.mode === "mock") writeSaved("mock-month", lagosMonthStartISO());
        return keep(session);
      } catch (err) {
        if (err instanceof NetworkError && (await canStartHere(config))) return startRound(config);
        throw err;
      }
    },

    // The streak and XP moved on the phone, until the server has them.
    getProgress: () => (!navigator.onLine && storedMember() ? Promise.resolve(deviceProgress()) : server.getProgress()),

    async getSession(id) {
      if (isDeviceRound(id)) return getDeviceSession(id);
      const session = await server.getSession(id);
      return session && keep(session);
    },

    async saveAnswer(id, questionId, option) {
      if (!isDeviceRound(id)) {
        const sent = await orMove(id, () => server.saveAnswer(id, questionId, option));
        if (sent) {
          const session = open.get(id);
          if (session) session.answers = { ...session.answers, [questionId]: option };
          return sent.answer;
        }
      }
      return saveDeviceAnswer(id, questionId, option);
    },

    async submitSession(id) {
      if (!isDeviceRound(id)) {
        const sent = await orMove(id, () => server.submitSession(id));
        if (sent) return sent.answer;
      }
      const round = await getRound(id);
      if (!round) throw new Error("That round is no longer on this phone.");
      const result = await finish(round);
      void sendRounds();
      return result;
    },

    async getResult(id) {
      if (!isDeviceRound(id)) return server.getResult(id);
      return (await getRound(id))?.result ?? null;
    },

    async recordResult(result) {
      if (!isDeviceRound(result.sessionId)) return server.recordResult(result);
      return { progress: deviceProgress(), reward: result.reward! };
    },

    // Only guests are counted, and a signed-in student is not one. Asking the server offline would hang.
    guestRoundsUsed: async () => (storedMember() ? 0 : server.guestRoundsUsed()),

    async listTopics(subjectId) {
      const fromDevice = async () =>
        (await savedSubjects())
          .find((s) => s.subjectId === subjectId)
          ?.topics.map((t) => ({ id: t.id, subjectId, name: t.name })) ?? [];
      if (!navigator.onLine) return fromDevice();
      return server.listTopics(subjectId);
    },

    async countQuestions(subjectId, topicId) {
      if (!navigator.onLine) return (await available(subjectId, topicId ?? null))?.questions.length ?? 0;
      return server.countQuestions(subjectId, topicId);
    },
  };
}
