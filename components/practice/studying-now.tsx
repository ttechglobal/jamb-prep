"use client";

import { studyingLabel, useStudyingNow } from "@/lib/study/studying-now";

/** A slim green pill with a pulsing dot: "12 people studying now". Hidden when the student is the only one. */
export function StudyingNowPill() {
  const count = useStudyingNow();
  if (count === null || count < 2) return null;
  return (
    <p className="inline-flex w-fit items-center gap-2 rounded-full bg-primary/10 py-1.5 pl-2.5 pr-3.5 text-sm font-semibold text-primary">
      <span aria-hidden className="relative flex size-2.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/50" />
        <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
      </span>
      {studyingLabel(count)}
    </p>
  );
}
