"use client";

import { useEffect, useMemo, useState } from "react";
import { useAppState } from "@/lib/app-state";
import { getReadCatalogue, getReadDone } from "@/lib/read/client";
import type { ReadCatalogue, ReadSubject } from "@/lib/read/types";

/**
 * What every Read screen needs: the catalogue (the student's own subjects first) and the set of lessons they have
 * finished. Both are cached, so moving between the hub and a subject costs no extra requests.
 */
export function useReadData() {
  const { profile, isGuest } = useAppState();
  const [catalogue, setCatalogue] = useState<ReadCatalogue | null>(null);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState<Set<string>>(new Set());

  useEffect(() => {
    let live = true;
    getReadCatalogue()
      .then((c) => live && setCatalogue(c))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (isGuest) return;
    let live = true;
    getReadDone()
      .then((ids) => live && setDone(new Set(ids)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [isGuest]);

  const mine = profile?.subjectIds ?? [];
  const subjects: ReadSubject[] = useMemo(
    () => [...(catalogue?.subjects ?? [])].sort((a, b) => Number(mine.includes(b.subjectId ?? "")) - Number(mine.includes(a.subjectId ?? ""))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `mine` is rebuilt every render; its contents are what matter
    [catalogue, profile?.subjectIds],
  );

  return { catalogue, subjects, failed, done, mine };
}

export const lessonCount = (s: ReadSubject) => s.topics.reduce((n, t) => n + t.lessons.length, 0);
export const finishedCount = (s: ReadSubject, done: Set<string>) => s.topics.reduce((n, t) => n + t.lessons.filter((l) => done.has(l.id)).length, 0);
