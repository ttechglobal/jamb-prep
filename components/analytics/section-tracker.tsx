"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { trackSection } from "@/lib/analytics";

/** The first rule that matches names the section. A game level counts as that game, not just the Games list. */
const SECTIONS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^\/games\/play\/([^/]+)\/[^/]+/, (m) => `game:${m[1]}`],
  [/^\/games\/(concord|maths)\/.+/, (m) => `game:${m[1]}`],
  [/^\/games\/exl\/([^/]+)/, (m) => `game:${m[1]}`],
  [/^\/games/, () => "games"],
  [/^\/read\/novel/, () => "novel"],
  [/^\/read/, () => "read"],
  [/^\/practice/, () => "practice"],
  [/^\/(plan|community)/, () => "plan"],
  [/^\/path/, () => "topics"],
  [/^\/leaderboard/, () => "ranks"],
  [/^\/study/, () => "study"],
  [/^\/settings/, () => "profile"],
];

/** Records which part of the app a student is in. Renders nothing. */
export function SectionTracker() {
  const pathname = usePathname();
  useEffect(() => {
    for (const [pattern, name] of SECTIONS) {
      const match = pathname.match(pattern);
      if (match) return trackSection(name(match));
    }
  }, [pathname]);
  return null;
}
