"use client";

import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { usePwa } from "@/components/pwa/pwa-provider";
import { Button } from "@/components/ui/button";
import { trackDaily } from "@/lib/analytics";
import { markNudged, nudgeDue } from "@/lib/pwa/nudge";

/**
 * Asks for a reminder on the result screen, while the student has just practised. Most never make a second visit,
 * which is when the pop-up would have asked. Shows only where reminders can be turned on and are off, at most
 * once in three days (shared with the pop-up).
 */
export function ReminderAsk() {
  const { reminders, busy, toggleReminders } = usePwa();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (reminders !== "off" || !nudgeDue("reminders")) return;
    markNudged("reminders");
    trackDaily("reminder_ask", { where: "results" });
    // Whether to ask depends on this device's storage, which is only readable after the first paint.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(true);
  }, [reminders]);

  if (!show || reminders !== "off") return null;

  return (
    <section aria-labelledby="remind-title" className="game-card mt-3 p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold-ink">
          <Bell className="size-5" />
        </span>
        <div>
          <h2 id="remind-title" className="font-display text-lg font-semibold leading-tight">
            Want a reminder tomorrow?
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">One short nudge to practise and keep your streak. Turn it off any time in Profile.</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Button size="lg" className="flex-1" disabled={busy} onClick={() => void toggleReminders()}>
          Remind me
        </Button>
        <Button variant="ghost" size="lg" onClick={() => setShow(false)}>
          Not now
        </Button>
      </div>
    </section>
  );
}
