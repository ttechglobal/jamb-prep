"use client";

import { headlineParts, useStudiedToday } from "@/lib/study/studied-today";

const FACES = ["bg-flame-soft", "bg-gold", "bg-primary/40", "bg-sky-soft"];

/**
 * A card: a few plain coloured circles, the number, and "students studied today" (or "this week" when today is quiet).
 * The circles stand for students and are not real people. Hidden when there is nothing honest to say.
 */
export function StudiedTodayCard() {
  const parts = headlineParts(useStudiedToday());
  if (!parts) return null;
  return (
    <section aria-label="Students studying" className="game-card flex items-center gap-3.5 p-3.5">
      <span aria-hidden className="flex">
        {FACES.map((c, i) => (
          <i key={i} className={`-ml-2 size-7 rounded-full border-2 border-card first:ml-0 ${c}`} />
        ))}
      </span>
      <p className="min-w-0">
        <span className="block font-display text-2xl font-extrabold leading-none">{parts.count}</span>
        <span className="block text-sm text-muted-foreground">{parts.label}</span>
      </p>
    </section>
  );
}
