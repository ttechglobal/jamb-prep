"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useReadData } from "@/hooks/use-read-data";
import { data } from "@/lib/data";
import { getPlan, type PlanData, type PlanTopic } from "@/lib/plan/client";
import { matchTopic } from "@/lib/read/match";
import type { Topic } from "@/lib/types";

/** The signed-in student's plan. `reload` after building it. */
export function usePlan() {
  const [plan, setPlan] = useState<PlanData | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(
    () =>
      getPlan()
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
    data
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
    return catalogue.subjects
      .filter((s) => s.subjectId === topic.subjectId)
      .flatMap((s) => s.topics.flatMap((t) => t.lessons.map((l) => ({ lesson: l, match: matchTopic(bank, [l.topicTitle, t.title, l.title]) }))))
      .filter((x) => x.match && topic.topicNames.includes(x.match.name))
      .map((x) => x.lesson);
  }, [topic, bank, catalogue, failed]);

  return { lessons, done };
}
