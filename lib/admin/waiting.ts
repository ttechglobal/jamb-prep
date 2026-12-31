import "server-only";
import { adminRpc } from "@/lib/admin/data";

interface Job {
  n: number;
  oldest?: string | null;
}

/** Jobs only the owner can do, from admin_waiting. */
export interface Waiting {
  payouts: Job & { kobo: number };
  rewards: Job & { naira: number };
  resets: Job;
  reports: Job;
  keys: Job;
  schools: Job;
  reminders: { members: number; enabled: boolean | null; last_sent: string | null };
}

/** Only call this behind the admin gate. Kept ten minutes like the other numbers; doing a job clears it. */
export const adminWaiting = () => adminRpc<Waiting>("admin_waiting");

/** Reminders are on, people want them, and none has gone out for a day and a half. */
export const remindersStopped = (w: Waiting, at: string) =>
  w.reminders.enabled !== false && w.reminders.members > 0 && Date.parse(at) - (w.reminders.last_sent ? Date.parse(w.reminders.last_sent) : 0) > 36 * 3_600_000;

/** Doubtful answer keys are left out: many are only hard questions, and a count that never empties gets ignored. */
export function menuCounts(w: Waiting, at: string) {
  const pay = w.payouts.n + w.rewards.n;
  return { students: w.resets.n, questions: w.reports.n, money: pay, today: w.resets.n + w.reports.n + pay + w.schools.n + (remindersStopped(w, at) ? 1 : 0) };
}
