"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

/** The tabs it floats on: Practice, Study, Progress and Ranks. */
const ON = /^\/(practice|read(\/subject\/[^/]+)?|progress|leaderboard)$/;

function Button() {
  if (!ON.test(usePathname())) return null;
  return (
    <Link
      href="/shorts"
      aria-label="JAMB Prep Shorts: one tap to a question"
      className="shorts-hop fixed right-3.5 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 flex h-[4.5rem] w-[4.375rem] flex-col overflow-hidden rounded-[1.25rem] border-[3px] border-white bg-white shadow-[0_8px_18px_rgb(20_83_45/0.35)] sm:right-6 sm:bottom-6"
    >
      <span className="grid flex-1 place-items-center">
        <svg width="38" height="38" viewBox="0 0 48 48" aria-hidden>
          <path d="M13 10C13 7 16 5.5 18.6 7l21 13.5c2.5 1.6 2.5 5.4 0 7l-21 13.5c-2.6 1.5-5.6 0-5.6-3z" fill="#15803D" stroke="#14532D" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="40" cy="9" r="5.5" fill="#FBBF24" />
        </svg>
      </span>
      <span className="block bg-[#14532D] pt-0.5 pb-1 text-center font-display text-xs font-semibold tracking-wide text-white">SHORTS</span>
    </Link>
  );
}

export function ShortsButton() {
  return (
    <Suspense fallback={null}>
      <Button />
    </Suspense>
  );
}
