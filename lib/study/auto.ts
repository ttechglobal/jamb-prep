/**
 * Study time that counts by itself: while a student is on a round, a lesson, the novel or a game, the screen is
 * showing and they have touched something recently. A lesson or game sits in a frame, whose taps this page cannot
 * see: a lesson reports them (see lib/read/exl.ts), and a game is simply given longer.
 */
export const TICK_SECONDS = 5;
const IDLE_MS = 3 * 60_000;
const IDLE_IN_GAME_MS = 10 * 60_000;

/** The pages that are study. Lists and menus are not. */
const STUDY = [/^\/session\/[^/]+/, /^\/read\/(?!subject(\/|$))[^/]+/, /^\/games\/(exl|concord\/|play\/[^/]+\/|maths\/[^/]+\/)[^/]*/];

/** Calls `onTick` every few seconds of study. Returns a function that stops watching. */
export function watchStudy(onTick: () => void) {
  let last = Date.now();
  const touch = () => {
    last = Date.now();
  };
  const onMessage = (e: MessageEvent) => {
    const source = (e.data as { source?: string } | null)?.source;
    if (source === "jp-activity" || source === "exl-lesson") touch();
  };
  const events = ["pointerdown", "keydown", "scroll", "touchmove"] as const;
  for (const name of events) window.addEventListener(name, touch, { capture: true, passive: true });
  // Focus moving into a frame is the last thing this page hears of a tap there.
  window.addEventListener("blur", touch);
  window.addEventListener("message", onMessage);

  const id = window.setInterval(() => {
    if (document.visibilityState !== "visible" || !STUDY.some((re) => re.test(window.location.pathname))) return;
    const inGame = document.activeElement?.tagName === "IFRAME" && window.location.pathname.startsWith("/games/");
    if (Date.now() - last < (inGame ? IDLE_IN_GAME_MS : IDLE_MS)) onTick();
  }, TICK_SECONDS * 1000);

  return () => {
    window.clearInterval(id);
    for (const name of events) window.removeEventListener(name, touch, { capture: true });
    window.removeEventListener("blur", touch);
    window.removeEventListener("message", onMessage);
  };
}
