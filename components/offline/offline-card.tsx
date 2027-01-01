"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useOnline } from "@/components/offline/notes";
import { SUBJECTS } from "@/lib/catalog";
import { bankVersion, savedSubjects, savingSubject, watchBank } from "@/lib/offline/bank";
import { waitingRounds } from "@/lib/offline/upload";
import { cn } from "@/lib/utils";

/** On Profile: which subjects are saved on this device. */
export function OfflineCard({ subjectIds }: { subjectIds: string[] }) {
  const online = useOnline();
  const version = useSyncExternalStore(watchBank, bankVersion, () => 0);
  const [saved, setSaved] = useState<string[] | null>(null);
  const [waiting, setWaiting] = useState(0);

  useEffect(() => {
    let live = true;
    savedSubjects()
      .then((s) => live && setSaved(s.filter((x) => x.complete).map((x) => x.subjectId)))
      .catch(() => {});
    waitingRounds()
      .then((n) => live && setWaiting(n))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [version]);

  // Nothing is shown where the browser will not store anything.
  if (!saved) return null;
  const now = savingSubject();

  return (
    <section aria-labelledby="offline-title" className="game-card p-4">
      <h2 id="offline-title" className="text-lg font-semibold">
        Offline
      </h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Your subjects save by themselves when you have internet. Then you can practise without data.</p>
      <ul className="mt-2" aria-live="polite">
        {subjectIds.map((id) => {
          const done = saved.includes(id);
          const state = now === id ? "Saving…" : done ? "Saved" : online ? "Not saved yet" : "Waiting for internet";
          return (
            <li key={id} className="flex items-center justify-between gap-3 border-t-2 py-2.5 first:border-t-0">
              <span className="font-medium">{SUBJECTS.find((s) => s.id === id)?.name}</span>
              <span className={cn("text-sm font-semibold", done && now !== id ? "text-primary" : "text-muted-foreground")}>{state}</span>
            </li>
          );
        })}
      </ul>
      {waiting ? (
        <p className="flex items-center justify-between gap-3 border-t-2 pt-2.5 font-medium">
          Rounds to send
          <span className="text-sm font-semibold text-muted-foreground">{waiting}, sent when you&apos;re online</span>
        </p>
      ) : null}
    </section>
  );
}
