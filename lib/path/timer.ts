/**
 * The timer on a topic round. The student picks minutes for the whole round, and only sensible choices are offered:
 * never less than half a minute a question, never more than four. Five questions top out at 20 minutes.
 */

const CHOICES = [3, 5, 10, 15, 20, 30, 40, 60];
const MIN_SEC_PER_QUESTION = 30;
const MAX_SEC_PER_QUESTION = 240;
/** A real JAMB paper gives about this long for each question. */
const EXAM_SEC_PER_QUESTION = 40;

/** The minutes on offer for a round of this length, at most five. */
export function timerOptions(count: number): number[] {
  const fit = CHOICES.filter((m) => {
    const sec = (m * 60) / count;
    return sec >= MIN_SEC_PER_QUESTION && sec <= MAX_SEC_PER_QUESTION;
  });
  return fit.slice(0, 5);
}

/** The pre-selected choice: the one closest to a minute a question. */
export function defaultMinutes(count: number): number {
  const options = timerOptions(count);
  return options.reduce((best, m) => (Math.abs(m / count - 1) < Math.abs(best / count - 1) ? m : best), options[0]);
}

/** "About 1 min per question", "30 sec per question". */
export function paceText(minutes: number, count: number): string {
  const sec = Math.round((minutes * 60) / count);
  if (sec < 60) return `${sec} sec per question`;
  const m = sec / 60;
  const text = Number.isInteger(m) ? String(m) : m.toFixed(1).replace(/\.0$/, "");
  return `${text} min per question`;
}

/** True when the pace is close to what the real exam gives. */
export function isExamPace(minutes: number, count: number): boolean {
  const sec = (minutes * 60) / count;
  return Math.abs(sec - EXAM_SEC_PER_QUESTION) <= 10;
}
