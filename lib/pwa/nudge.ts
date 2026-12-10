/** How often this device is asked to do something (install, reminders, get the offline app). Never throws. */

export type NudgeKind = "offline" | "install" | "reminders";

const REPEAT_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

const key = (kind: NudgeKind) => `jp:nudge:${kind}`;

function read(kind: NudgeKind): { shown: number; at: number } {
  try {
    return JSON.parse(localStorage.getItem(key(kind)) ?? "") as { shown: number; at: number };
  } catch {
    return { shown: 0, at: 0 };
  }
}

/** Never asked, or last asked three or more days ago. */
export function nudgeDue(kind: NudgeKind) {
  const { shown, at } = read(kind);
  return Date.now() - at >= (shown === 0 ? 0 : REPEAT_AFTER_MS);
}

export function markNudged(kind: NudgeKind) {
  try {
    localStorage.setItem(key(kind), JSON.stringify({ shown: read(kind).shown + 1, at: Date.now() }));
    sessionStorage.setItem("jp:nudged", "1");
  } catch {
    // Private mode: the nudge may repeat, which is harmless.
  }
}

/** One ask per visit. */
export function nudgedThisSession() {
  try {
    return sessionStorage.getItem("jp:nudged") === "1";
  } catch {
    return false;
  }
}
