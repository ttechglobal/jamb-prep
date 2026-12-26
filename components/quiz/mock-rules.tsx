"use client";

import { AppWindow, Clock, Copy, Loader2, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** What a student agrees to before the clock starts. */
export function MockRules({ title, questions, minutes, busy, onStart, onBack }: { title: string; questions: number; minutes: number; busy: boolean; onStart: () => void; onBack: () => void }) {
  const rules = [
    { icon: Clock, head: `${questions} questions in ${minutes} minutes`, text: "One attempt." },
    { icon: RotateCcw, head: "You can leave and continue", text: "Close the page and your time stops. Open the mock again on this phone and browser before it closes to carry on." },
    { icon: AppWindow, head: "Stay on this page", text: "Every time you open another tab or app it is counted and shown on your result. Your mock carries on." },
    { icon: Copy, head: "No copying", text: "Copying and selecting text are off during the mock." },
  ];
  return (
    <div className="space-y-3">
      <div className="game-card p-4">
        <p className="font-display text-sm font-semibold text-muted-foreground">{title}</p>
        <h1 className="text-2xl font-semibold">Before you begin</h1>
        <ul className="mt-2 divide-y">
          {rules.map(({ icon: Icon, head, text }) => (
            <li key={head} className="flex gap-3 py-3">
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <span>
                <span className="block font-semibold leading-tight">{head}</span>
                <span className="block text-sm text-muted-foreground">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <Button size="xl" className="w-full" disabled={busy} onClick={onStart}>
        {busy ? <Loader2 className="animate-spin" aria-label="Starting" /> : <><Play className="fill-current" aria-hidden /> Begin the mock</>}
      </Button>
      <Button size="xl" variant="outline" className="w-full" disabled={busy} onClick={onBack}>
        Back
      </Button>
    </div>
  );
}
