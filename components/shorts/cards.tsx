"use client";

import { useEffect } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { chunky } from "@/components/shorts/parts";
import { track, trackDaily } from "@/lib/analytics";
import { useAppState } from "@/lib/app-state";
import { SUBJECTS } from "@/lib/catalog";
import { nairaText, PREMIUM_LENGTH, premiumPrice, subscribeLink } from "@/lib/premium";
import { MASCOT, SHORTS_BG } from "@/lib/shorts/client";

/** The cards that sit between questions. Each has Continue and nothing that suggests stopping. */

function Card({ bg, label, art, children, foot }: { bg: string; label: string; art?: React.ReactNode; children: React.ReactNode; foot: React.ReactNode }) {
  return (
    <section aria-label={label} className="relative flex min-h-0 flex-1 flex-col overflow-hidden" style={{ background: bg }}>
      <div aria-hidden className="shorts-dots absolute inset-0" />
      {art}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-6 pb-[max(1.125rem,env(safe-area-inset-bottom))]">
        <div className="m-auto flex w-full flex-col items-center gap-3.5 px-2 py-2 text-center">{children}</div>
        <div className="flex shrink-0 flex-col gap-2.5">{foot}</div>
      </div>
    </section>
  );
}

function Mascot({ pose, className }: { pose: keyof typeof MASCOT; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={MASCOT[pose]} alt="" className={className} />;
}

function Next({ onClick, quiet }: { onClick: () => void; quiet?: boolean }) {
  return (
    <button type="button" autoFocus onClick={onClick} className={chunky(quiet ? "quiet" : "gold")}>
      Continue
    </button>
  );
}

export function SetDoneCard({ right, total, subjectId, nextSubjectId, loading, onContinue }: { right: number; total: number; subjectId: string; nextSubjectId: string | null; loading: boolean; onContinue: () => void }) {
  const name = (id: string) => SUBJECTS.find((s) => s.id === id)?.shortName ?? "";
  return (
    <Card
      bg="#15803D"
      label="Set finished"
      foot={
        <button type="button" autoFocus onClick={onContinue} disabled={loading} className={chunky("gold")}>
          {loading ? "Getting the next ones…" : "Continue"}
        </button>
      }
    >
      <Mascot pose="encouraging" className="w-52" />
      <p className="font-display text-5xl font-semibold">
        {right} out of {total}
      </p>
      <p className="text-[1.0625rem] font-semibold">{name(subjectId)} done. {right * 2 >= total ? "Well done!" : "Every try counts."}</p>
      {nextSubjectId ? (
        <div className="mt-4 flex items-center gap-3 rounded-[1.125rem] bg-white py-2.5 pr-5 pl-2.5 text-[#17231C]">
          <SubjectIcon id={nextSubjectId} className="size-11" />
          <span className="font-display text-lg font-semibold">Next: {name(nextSubjectId)}</span>
        </div>
      ) : null}
    </Card>
  );
}

/** Where the confetti falls: left and top as percentages, then colour and tilt. */
const BITS: [number, number, string, number][] = [
  [7, 7, "#fff", 20], [85, 6, "#F87171", -30], [18, 18, "#38BDF8", 45], [89, 22, "#FBBF24", 15], [5, 35, "#FBBF24", -15], [91, 40, "#fff", 40],
  [10, 53, "#F87171", 30], [85, 56, "#38BDF8", -45], [51, 4, "#FBBF24", 60], [33, 11, "#F472B6", -20], [69, 14, "#fff", 10],
];

export function MilestoneCard({ count, right, moreThanYesterday, streak, target, onContinue }: { count: number; right: number; moreThanYesterday: number; streak: number; target: number; onContinue: () => void }) {
  const stats: [string, string, string][] = [[String(right), "right", "#15803D"]];
  if (moreThanYesterday > 0) stats.push([`+${moreThanYesterday}`, "on yesterday", "#C2410C"]);
  if (streak > 0) stats.push([String(streak), "day streak", "#C2410C"]);
  return (
    <Card
      bg="#15803D"
      label={`${count} questions today`}
      art={
        <>
          <div aria-hidden className="absolute -top-36 left-1/2 size-[50rem] -translate-x-1/2 rounded-full" style={{ background: "repeating-conic-gradient(rgb(255 255 255 / 0.09) 0 10deg, transparent 10deg 20deg)" }} />
          {BITS.map(([x, y, color, tilt], i) => (
            <span
              key={i}
              aria-hidden
              data-confetti
              className="shorts-bit absolute rounded-[3px]"
              style={{ left: `${x}%`, top: `${y}%`, width: i % 3 ? 10 : 14, height: i % 3 ? 18 : 14, background: color, rotate: `${tilt}deg`, animationDelay: `${(i % 5) * 0.25}s` }}
            />
          ))}
        </>
      }
      foot={<Next onClick={onContinue} />}
    >
      <Mascot pose="cheering" className="relative z-10 -mb-8 w-56" />
      <div className="rounded-[1.625rem] border-b-[7px] border-[#D97706] bg-[#FBBF24] px-9 pt-2.5 pb-3.5 text-[#713F12]">
        <p className="font-display text-[5.75rem] leading-none font-semibold">{count}</p>
        <p className="font-display text-xl font-semibold">questions today!</p>
      </div>
      <div className="flex w-full gap-2.5">
        {stats.map(([n, label, color]) => (
          <div key={label} className="flex-1 rounded-[1.125rem] border-b-[5px] border-[#C6D2CB] bg-white px-1 py-2.5">
            <p className="font-display text-[1.75rem] font-semibold" style={{ color }}>
              {n}
            </p>
            <p className="text-xs font-bold text-[#55655C]">{label}</p>
          </div>
        ))}
      </div>
      <p className="text-[1.0625rem] font-semibold">{target > 0 ? `You're on fire. Your ${target} is waiting!` : "You're on fire. Keep it going!"}</p>
    </Card>
  );
}

function GetPremium() {
  const { account, profile } = useAppState();
  return (
    <>
      <a
        href={subscribeLink({ name: profile?.displayName ?? "", account: account?.email ?? "" })}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => void track("shorts_premium_tap")}
        className={chunky("gold")}
      >
        Get Premium
      </a>
      <p className="text-center text-xs opacity-80">Opens WhatsApp</p>
    </>
  );
}

export function PremiumCard({ onContinue }: { onContinue: () => void }) {
  useEffect(() => void track("shorts_premium_shown"), []);
  return (
    <Card
      bg="#14532D"
      label="Get Premium"
      foot={
        <>
          <GetPremium />
          <Next quiet onClick={onContinue} />
        </>
      }
    >
      <Mascot pose="waving" className="w-48" />
      <p className="font-display text-[2.125rem] leading-tight font-semibold">Want more questions?</p>
      <p className="text-[1.0625rem] font-semibold">You&apos;re practising with a limited set. Premium gives you thousands more.</p>
      <p className="mt-2 font-display text-2xl font-semibold text-[#FBBF24]">
        {nairaText(premiumPrice())} for {PREMIUM_LENGTH}
      </p>
    </Card>
  );
}

export function GameCard({ title, count, onPlay, onSkip }: { title: string; count: number; onPlay: () => void; onSkip: () => void }) {
  useEffect(() => trackDaily("shorts_game_shown", {}), []);
  return (
    <Card
      bg="#15803D"
      label="Game break"
      foot={
        <>
          <button type="button" autoFocus onClick={onPlay} className={chunky("gold")}>
            Play
          </button>
          <button type="button" onClick={onSkip} className={chunky("quiet")}>
            Skip
          </button>
        </>
      }
    >
      <Mascot pose="cheering" className="w-52" />
      <p className="font-display text-[2.125rem] leading-tight font-semibold">Game break!</p>
      <p className="text-[1.0625rem] font-semibold">
        {count > 1 ? `${count} quick games, starting with ${title}.` : `A quick game: ${title}.`}
      </p>
    </Card>
  );
}

export function RepeatsCard({ subjectId, onContinue }: { subjectId: string; onContinue: () => void }) {
  useEffect(() => void track("shorts_premium_shown"), []);
  return (
    <Card
      bg={SHORTS_BG[subjectId] ?? "#14532D"}
      label="Questions repeating"
      foot={
        <>
          <GetPremium />
          <Next quiet onClick={onContinue} />
        </>
      }
    >
      <Mascot pose="thinking" className="w-48" />
      <p className="font-display text-[2.125rem] leading-tight font-semibold">You&apos;ve seen these before</p>
      <p className="text-[1.0625rem] font-semibold">These {SUBJECTS.find((s) => s.id === subjectId)?.shortName} questions are coming round again. Premium has new ones.</p>
    </Card>
  );
}
