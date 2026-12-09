"use client";

import { Flame } from "lucide-react";
import { LevelBar } from "@/components/game/game-ui";
import { ActivityChart } from "@/components/progress/activity-chart";
import { Accuracy } from "@/components/progress/accuracy";
import { useAppState } from "@/lib/app-state";
import { liveStreak } from "@/lib/game/rules";

/** How practice has been going: accuracy first, then habits. Shown on Ranks and on the profile. */
export function ProgressSection() {
  const { profile, progress } = useAppState();
  if (!profile) return null;

  const stats: [string, number][] = [
    ["Rounds", progress.sessionsCompleted],
    ["Questions", progress.questionsAnswered],
    ["Best streak", progress.bestStreak],
  ];

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
      <Accuracy />
      <div className="flex flex-col gap-4">
        <section aria-label="Your stats" className="game-card p-4">
          <LevelBar xp={progress.xp} />
          <div className="mt-3 flex items-center gap-3 rounded-xl bg-flame-soft p-3 text-flame">
            <Flame className="size-7" aria-hidden />
            <p className="font-display text-xl font-semibold leading-none">
              {liveStreak(progress)} <span className="text-sm font-medium">day streak</span>
            </p>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 border-t-2 pt-3 text-center">
            {stats.map(([label, value]) => (
              <div key={label}>
                <dd className="font-display text-xl font-semibold">{value}</dd>
                <dt className="text-xs text-muted-foreground">{label}</dt>
              </div>
            ))}
          </dl>
        </section>

        <ActivityChart />
      </div>

    </div>
  );
}
