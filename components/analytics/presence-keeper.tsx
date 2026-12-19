"use client";

import { useStudyingNow } from "@/lib/study/studying-now";

/** Keeps the student counted as "studying now" on every screen, not only Practice. Renders nothing. */
export function PresenceKeeper() {
  useStudyingNow();
  return null;
}
