"use client";

import Link from "next/link";
import { BookOpenCheck, ChevronRight, Clock, Gift, Loader2, Trophy, Zap } from "lucide-react";
import { useState } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { PartnerCard } from "@/components/partners/partner-card";
import { PracticeTabs } from "@/components/practice/practice-tabs";
import { FreeNotice } from "@/components/premium/free-notice";
import { FreePlanLine } from "@/components/premium/free-line";
import { Button } from "@/components/ui/button";
import { usePremium } from "@/hooks/use-premium";
import { useStartSession } from "@/hooks/use-start-session";
import { useAppState } from "@/lib/app-state";
import { quickFive } from "@/lib/engine/presets";
import { SUBJECTS } from "@/lib/catalog";
import { PARTNERS_VISIBLE } from "@/lib/path/flag";
import { cn } from "@/lib/utils";

/**
 * Practice, the home page: Quick Five first, then the other three ways to practise, then invites. The study plan has
 * its own tab. The level and desired score live on the profile. Community quizzes are reached by their link, not from here.
 */
export default function PracticePage() {
  const { profile, isGuest } = useAppState();
  const premium = usePremium();

  if (!profile) return null;

  return (
    <div>
      <PracticeTabs active="practice" />
      <h1 className="mb-4 text-3xl font-semibold leading-tight sm:text-4xl lg:mb-6">Practice</h1>

      <div className="flex flex-col gap-4">
        <FreeNotice />
        <FreePlanLine />
        <QuickFiveBlock />

        <section aria-labelledby="more-title" className="flex flex-col gap-3 lg:grid lg:grid-cols-3">
          <h2 id="more-title" className="-mb-1 mt-1 font-display text-lg font-semibold lg:col-span-3">
            More ways to practise
          </h2>
          <ModeCard href="/practice/mock" icon={Trophy} tint="bg-violet-soft text-violet" title="Mock Exam" description={premium ? "Full UTME CBT, 2 hours" : "One free each month"} />
          <ModeCard href="/practice/subject" icon={BookOpenCheck} tint="bg-sky-soft text-sky" title="Subject Practice" description="Pick a subject and topic" />
          <ModeCard href="/practice/timed" icon={Clock} tint="bg-flame-soft text-flame" title="Timed Practice" description="Beat the clock" />
        </section>

        {isGuest ? null : <InviteCard />}
        {PARTNERS_VISIBLE ? <PartnerCard /> : null}
      </div>
    </div>
  );
}

/** The green Quick Five block with a button for each of the student's subjects. */
function QuickFiveBlock() {
  const { profile } = useAppState();
  const { start, starting } = useStartSession();
  const [chosen, setChosen] = useState<string | null>(null);
  if (!profile) return null;

  return (
    <section aria-labelledby="quick-five-title" className="rounded-3xl border-b-[6px] border-primary-edge bg-primary p-5 text-primary-foreground lg:p-7">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gold text-gold-ink">
          <Zap className="size-6 fill-gold text-gold-edge" strokeWidth={2.2} />
        </span>
        <div className="min-w-0">
          <h2 id="quick-five-title" className="text-3xl font-semibold leading-tight lg:text-4xl">
            Quick Five
          </h2>
          <p className="mt-0.5 text-[0.95rem] leading-snug text-primary-foreground/85">Five questions. Pick a subject to start.</p>
        </div>
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-2.5 lg:mt-5 lg:grid-cols-4">
        {profile.subjectIds.map((id) => {
          const subject = SUBJECTS.find((s) => s.id === id);
          const busy = starting && chosen === id;
          return (
            <li key={id}>
              <Button
                variant="white"
                size="lg"
                aria-label={`Quick Five in ${subject?.name}`}
                disabled={starting}
                onClick={() => {
                  setChosen(id);
                  start(quickFive([id]));
                }}
                className="h-14 w-full justify-start gap-2 px-2.5"
              >
                <SubjectIcon id={id} className="size-8 rounded-lg" iconClassName="size-4" />
                <span className="min-w-0 flex-1 truncate text-left text-[0.95rem]">{subject?.shortName}</span>
                {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Points for inviting friends. No request is made here, so the page stays as light as before. */
function InviteCard() {
  return (
    <Link href="/invite" className="game-card game-tap flex items-center gap-3.5 border-gold-edge/30 bg-gold-soft p-4 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gold text-gold-ink">
        <Gift className="size-6" strokeWidth={2.4} />
      </span>
      <span className="min-w-0 flex-1 text-gold-ink">
        <span className="block font-display text-lg font-semibold leading-tight">Invite friends, earn airtime</span>
        <span className="block text-sm">Points for every friend who joins.</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-gold-ink" aria-hidden />
    </Link>
  );
}

/** A wide row on a phone, a tall card on a desktop. */
function ModeCard({
  href,
  icon: Icon,
  tint,
  title,
  description,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  tint: string;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "game-card game-tap group flex items-center gap-3.5 p-4 text-left lg:min-h-30 lg:flex-col lg:items-start lg:gap-0",
        "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      )}
    >
      <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl lg:size-10 lg:rounded-xl", tint)}>
        <Icon className="size-6 lg:size-5" strokeWidth={2.4} />
      </span>
      <span className="min-w-0 flex-1 lg:mt-auto lg:flex-none lg:pt-3">
        <span className="block font-display text-lg font-semibold leading-tight lg:text-[1.05rem]">{title}</span>
        <span className="block text-sm text-muted-foreground lg:text-xs">{description}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground lg:hidden" aria-hidden />
    </Link>
  );
}
