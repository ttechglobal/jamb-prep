import "server-only";
import type { Activity } from "@/components/admin/student-groups";
import type { Board } from "@/components/admin/top-students";
import type { UserRow } from "@/components/admin/users-view";
import { adminDb } from "@/lib/admin/auth";
import { adminRpc } from "@/lib/admin/data";
import type { Source } from "@/lib/admin/source";
import { windowArgs, type Window } from "@/lib/admin/window";

export interface StudentsPage {
  total: number;
  users: UserRow[];
  boards: Board[];
  activity: Activity[];
  /** Ids of members who practised, and who joined, in the range. */
  active: string[];
  joined: string[];
  sources: Record<string, { source: Source; by: string | null }>;
}

/** Students whose Premium is only the free days of a new account, so they are not counted as paying. */
export async function studentsOnFreeDays(): Promise<Set<string>> {
  const { data } = await adminDb().from("profiles").select("id, premium_until, trial_until").gt("trial_until", new Date().toISOString());
  return new Set((data ?? []).filter((p) => p.premium_until === p.trial_until).map((p) => p.id as string));
}

/** One read shared by the Students tabs. */
export const studentsPage = (w: Window) => adminRpc<StudentsPage>("admin_students_page", windowArgs(w));
