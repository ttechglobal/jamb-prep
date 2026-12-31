import "server-only";
import type { Activity } from "@/components/admin/student-groups";
import type { Board } from "@/components/admin/top-students";
import type { UserRow } from "@/components/admin/users-view";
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

/** One read shared by the Students tabs. */
export const studentsPage = (w: Window) => adminRpc<StudentsPage>("admin_students_page", windowArgs(w));
