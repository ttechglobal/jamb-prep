"use client";

import { useEffect, useState } from "react";
import { getPath } from "@/lib/path/client";
import type { PathUnit } from "@/lib/path/types";
import { getPlan } from "@/lib/plan/client";
import { isLessonLocked, locateLesson } from "@/lib/read/next";
import { loadUnitReading } from "@/lib/read/for-unit";
import { matchTopic } from "@/lib/read/match";
import type { ReadCatalogue } from "@/lib/read/types";

export type SuggestionWhy = "weak" | "plan" | "asked";

export type ReadSuggestion = {
  lessonId: string;
  title: string;
  subjectName: string;
  subjectId: string | null;
  topic: string;
  why: SuggestionWhy;
};

const SHOWN = 3;
/** Below this best round (percent) a topic counts as one the student is struggling with. */
const WEAK_BELOW = 60;

/**
 * Up to three lessons worth reading next, never one already read, never one locked on a free account:
 *  - weak: topics where the student's practice scores are low, or flagged to come back to, lowest first;
 *  - plan: topics on the study plan's current week that are not read yet;
 *  - asked: the most asked topics in past papers that the student has not practised or read.
 * One of each comes first, then the lists fill any gaps. As lessons are read the list moves on.
 */
export function useReadSuggestions(opts: { catalogue: ReadCatalogue | null; done: Set<string>; subjectIds: string[]; premium: boolean; enabled: boolean }) {
  const { catalogue, done, subjectIds, premium, enabled } = opts;
  const [picked, setPicked] = useState<Record<SuggestionWhy, { id: string }[]> | null>(null);
  const key = subjectIds.join(",");

  useEffect(() => {
    if (!enabled || !catalogue || subjectIds.length === 0) return;
    let live = true;
    (async () => {
      const weak: { id: string; rank: number }[] = [];
      const asked: { id: string; rank: number }[] = [];
      const plan: { id: string; rank: number }[] = [];

      await Promise.all(
        subjectIds.map(async (subjectId) => {
          const path = await getPath(subjectId).catch(() => null);
          if (!path || path.units.length === 0) return;
          const reading = await loadUnitReading(subjectId, path.units.map((u) => ({ id: u.id, name: u.name }))).catch(() => null);
          if (!reading) return;
          const firstLesson = (u: PathUnit) => (reading.get(u.id) ?? []).find((l) => !done.has(l.id));
          for (const u of path.units) {
            const lesson = firstLesson(u);
            if (!lesson) continue;
            const struggling = u.revisit || (u.percent !== null && u.percent < WEAK_BELOW);
            if (struggling) weak.push({ id: lesson.id, rank: u.percent ?? 0 });
            else if (u.rounds === 0) asked.push({ id: lesson.id, rank: u.askedRank });
          }
        }),
      );

      // The plan's current week: any topic not yet read, matched to a lesson by name.
      const planData = await getPlan().catch(() => null);
      const week = planData?.plan?.weeks.find((w) => w.week === planData.currentWeek);
      for (const t of week?.topics ?? []) {
        if (t.read) continue;
        const subject = catalogue.subjects.find((s) => s.subjectId === t.subjectId);
        const lesson = subject?.topics
          .flatMap((tp) => tp.lessons)
          .find((l) => !done.has(l.id) && matchTopic(t.topicNames.map((name, i) => ({ id: String(i), subjectId: t.subjectId, name })), [l.topicTitle, l.title]));
        if (lesson) plan.push({ id: lesson.id, rank: plan.length });
      }

      if (!live) return;
      const byRank = (a: { rank: number }, b: { rank: number }) => a.rank - b.rank;
      setPicked({ weak: weak.sort(byRank), plan: plan.sort(byRank), asked: asked.sort(byRank) });
    })();
    return () => {
      live = false;
    };
    // `done` and `subjectIds` are read through `key` and `done.size`; they are rebuilt every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, catalogue, key, done.size]);

  if (!picked || !catalogue) return null;

  const out: ReadSuggestion[] = [];
  const seen = new Set<string>();
  const take = (why: SuggestionWhy, id: string) => {
    if (out.length >= SHOWN || seen.has(id) || done.has(id) || isLessonLocked(catalogue, id, premium)) return false;
    const where = locateLesson(catalogue, id);
    if (!where) return false;
    const lesson = where.topic.lessons.find((l) => l.id === id);
    if (!lesson) return false;
    seen.add(id);
    out.push({ lessonId: id, title: lesson.title, subjectName: where.subject.name, subjectId: where.subject.subjectId, topic: where.topic.title, why });
    return true;
  };
  // One from each list first, so the three are a mix; then fill from whatever is left.
  for (const why of ["weak", "plan", "asked"] as const) {
    for (const c of picked[why]) if (take(why, c.id)) break;
  }
  for (const why of ["weak", "plan", "asked"] as const) for (const c of picked[why]) take(why, c.id);
  return out;
}
