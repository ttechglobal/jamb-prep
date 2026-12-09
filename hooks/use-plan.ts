"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useReadData } from "@/hooks/use-read-data";
import { data as dataSource } from "@/lib/data";
import { getPlan, type PlanData, type PlanTopic } from "@/lib/plan/client";
import { getReadCatalogue, getReadDone } from "@/lib/read/client";
import { matchTopic } from "@/lib/read/match";
import type { ReadCatalogue } from "@/lib/read/types";
import type { Topic } from "@/lib/types";

/** The lessons written for a plan topic. */
function lessonsFor(topic: PlanTopic, bank: Topic[], catalogue: ReadCatalogue) {
  return catalogue.subjects
    .filter((s) => s.subjectId === topic.subjectId)
    .flatMap((s) => s.topics.flatMap((t) => t.lessons.map((l) => ({ lesson: l, match: matchTopic(bank, [l.topicTitle, t.title, l.title]) }))))
    .filter((x) => x.match && topic.topicNames.includes(x.match.name))
    .map((x) => x.lesson);
}

/**
 * Marks each topic as read or not, since finishing one needs both reading and practice. If the lessons cannot be
 * loaded, practice alone counts, so a bad connection never takes a finished topic away.
 */
async function withReading(data: PlanData): Promise<PlanData> {
  if (!data.plan) return data;
  const topics = data.plan.weeks.flatMap((w) => w.topics);
  let isRead: (t: PlanTopic) => boolean = () => true;
  try {
    const subjects = [...new Set(topics.map((t) => t.subjectId))];
    const [catalogue, done, banks] = await Promise.all([
      getReadCatalogue(),
      getReadDone(),
      Promise.all(subjects.map(async (id) => [id, await dataSource.listTopics(id)] as const)),
    ]);
    const finished = new Set(done);
    const bank = new Map(banks);
    isRead = (t) => lessonsFor(t, bank.get(t.subjectId) ?? [], catalogue).every((l) => finished.has(l.id));
  } catch {
    // Offline or the notes are down.
  }
  return {
    ...data,
    plan: { ...data.plan, weeks: data.plan.weeks.map((w) => ({ ...w, topics: w.topics.map((t) => ({ ...t, read: isRead(t) })) })) },
  };
}

/** The signed-in student's plan. `reload` after building it. */
export function usePlan() {
  const [plan, setPlan] = useState<PlanData | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(
    () =>
      getPlan()
        .then(withReading)
        .then((p) => {
          setPlan(p);
          setFailed(false);
        })
        .catch(() => setFailed(true)),
    [],
  );

  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0);
    return () => clearTimeout(timer);
  }, [reload]);

  return { plan, failed, reload };
}

/** The bank topics of the student's free plan weeks, or null while loading. Empty without a plan. */
export function useFreePlanTopics(wanted: boolean) {
  const [names, setNames] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    getPlan()
      .then((p) => live && setNames(new Set(p.plan?.weeks.filter((w) => w.open).flatMap((w) => w.topics.flatMap((t) => t.topicNames)) ?? [])))
      .catch(() => live && setNames(new Set()));
    return () => {
      live = false;
    };
  }, [wanted]);
  return names;
}

/** The Read and Learn lessons for a plan topic, or null while they load. Empty means none is written yet. */
export function usePlanLessons(topic: PlanTopic | null | undefined) {
  const { catalogue, done, failed } = useReadData();
  const [bank, setBank] = useState<Topic[] | null>(null);
  const subjectId = topic?.subjectId;

  useEffect(() => {
    if (!subjectId) return;
    let live = true;
    dataSource
      .listTopics(subjectId)
      .then((t) => live && setBank(t))
      .catch(() => live && setBank([]));
    return () => {
      live = false;
    };
  }, [subjectId]);

  const lessons = useMemo(() => {
    if (!topic || !bank) return null;
    if (failed) return [];
    if (!catalogue) return null;
    return lessonsFor(topic, bank, catalogue);
  }, [topic, bank, catalogue, failed]);

  return { lessons, done };
}
