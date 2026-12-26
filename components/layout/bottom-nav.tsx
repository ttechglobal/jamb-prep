"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isFocusedPage, isMockPage } from "@/lib/games/session-route";
import { cn } from "@/lib/utils";

const INK = "#1F2937";
const stroke = { stroke: INK, strokeWidth: 2.4, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** Flat 2D illustrations: a bold outline and a few solid colours, so each tab is recognisable at a glance. */
function PracticeArt() {
  return (
    <svg viewBox="0 0 48 48" className="size-full" aria-hidden>
      <rect x="8" y="6" width="27" height="36" rx="4.5" fill="#22C55E" {...stroke} />
      <rect x="8" y="6" width="7" height="36" rx="3" fill="#15803D" {...stroke} />
      <path d="M21 16h9M21 22h9M21 28h6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <g transform="rotate(32 36 28)">
        <rect x="32.5" y="12" width="7" height="25" rx="1.5" fill="#FACC15" {...stroke} />
        <path d="M32.5 37h7l-3.5 7z" fill="#FDE7C0" {...stroke} />
        <rect x="32.5" y="12" width="7" height="5" rx="1.5" fill="#F87171" {...stroke} />
      </g>
    </svg>
  );
}

function RanksArt() {
  return (
    <svg viewBox="0 0 48 48" className="size-full" aria-hidden>
      <path d="M14 11H7c0 8 3 12 8 13M34 11h7c0 8-3 12-8 13" fill="none" {...stroke} />
      <path d="M13 6h22v13c0 6-5 10.500-11 10.500S13 25 13 19z" fill="#FACC15" {...stroke} />
      <path d="M24 10.500l2.200 4.600 5 .6-3.700 3.400 1 5-4.500-2.500-4.500 2.500 1-5-3.700-3.400 5-.6z" fill="#fff" stroke={INK} strokeWidth="1.600" strokeLinejoin="round" />
      <path d="M24 29.500V36" {...stroke} />
      <rect x="15" y="36" width="18" height="7" rx="2.500" fill="#F59E0B" {...stroke} />
    </svg>
  );
}

function ProgressArt() {
  return (
    <svg viewBox="0 0 48 48" className="size-full" aria-hidden>
      <rect x="6" y="26" width="9" height="16" rx="2.5" fill="#F87171" {...stroke} />
      <rect x="19.500" y="16" width="9" height="26" rx="2.5" fill="#FACC15" {...stroke} />
      <rect x="33" y="6" width="9" height="36" rx="2.5" fill="#22C55E" {...stroke} />
    </svg>
  );
}

function ReadArt() {
  return (
    <svg viewBox="0 0 48 48" className="size-full" aria-hidden>
      <path d="M24 12c-4-3.500-10-4.500-17-4v29c7-.5 13 .5 17 4z" fill="#38BDF8" {...stroke} />
      <path d="M24 12c4-3.500 10-4.500 17-4v29c-7-.5-13 .5-17 4z" fill="#7DD3FC" {...stroke} />
      <path d="M12 16c3 0 6 .5 8 1.500M12 22c3 0 6 .5 8 1.500M28 17.500c2-1 5-1.500 8-1.500M28 23.500c2-1 5-1.500 8-1.500" fill="none" stroke="#fff" strokeWidth="2.400" strokeLinecap="round" />
      <path d="M24 12v28" {...stroke} />
    </svg>
  );
}

function ProfileArt() {
  return (
    <svg viewBox="0 0 48 48" className="size-full" aria-hidden>
      <circle cx="24" cy="24" r="19" fill="#38BDF8" {...stroke} />
      <path d="M11.500 38c1.500-7 6.500-10 12.500-10s11 3 12.500 10c-3.500 3.200-7.800 5-12.500 5s-9-1.800-12.500-5z" fill="#22C55E" {...stroke} />
      <circle cx="24" cy="18.500" r="7.500" fill="#FDE7C0" {...stroke} />
    </svg>
  );
}

export const TABS = [
  { href: "/practice", label: "Practice", Art: PracticeArt },
  { href: "/read", label: "Study", Art: ReadArt },
  { href: "/progress", label: "Progress", Art: ProgressArt },
  { href: "/leaderboard", label: "Ranks", Art: RanksArt },
  { href: "/settings", label: "Profile", Art: ProfileArt },
];

/** The other pages that keep each tab lit. */
const ALSO: Record<string, string[]> = {
  "/practice": ["/community"],
  "/read": ["/games", "/plan", "/path", "/study"],
  "/settings": ["/levels", "/upgrade", "/invite", "/partners"],
};

export const isTabActive = (href: string, pathname: string) =>
  [href, ...(ALSO[href] ?? [])].some((base) => pathname === base || pathname.startsWith(`${base}/`));

export function BottomNav() {
  const pathname = usePathname();
  if (isFocusedPage(pathname) || isMockPage(pathname)) return null;

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t-2 bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 gap-1 px-2 pt-1.5 pb-1.5">
        {TABS.map(({ href, label, Art }) => {
          const active = isTabActive(href, pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-2xl px-1 pb-1 pt-1.5 font-display text-[0.7rem] font-semibold leading-none transition-colors",
                  "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  active ? "bg-secondary text-secondary-foreground" : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "block size-9 transition-transform duration-150",
                    active ? "-translate-y-0.5 scale-110" : "opacity-75 saturate-50",
                  )}
                >
                  <Art />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
