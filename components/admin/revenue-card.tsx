"use client";

import { Eye, EyeOff } from "lucide-react";
import { useSyncExternalStore } from "react";

const KEY = "jp:admin:revenue";
const CHANGED = "jp:admin:revenue-changed";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function isHidden() {
  try {
    return localStorage.getItem(KEY) === "hidden";
  } catch {
    return false;
  }
}

/** Revenue, with an eye to hide it from anyone looking over a shoulder. The choice is kept on this device. */
export function RevenueCard({ value, note }: { value: string; note: string }) {
  // Hidden on the server, so a hidden amount never flashes while the page loads.
  const hidden = useSyncExternalStore(subscribe, isHidden, () => true);

  function toggle() {
    try {
      localStorage.setItem(KEY, hidden ? "shown" : "hidden");
    } catch {
      return;
    }
    window.dispatchEvent(new Event(CHANGED));
  }

  const Icon = hidden ? EyeOff : Eye;
  return (
    <div className="game-card relative p-3">
      <p className="pr-9 text-sm font-semibold leading-tight text-muted-foreground">Money in</p>
      <button
        type="button"
        onClick={toggle}
        aria-label={hidden ? "Show revenue" : "Hide revenue"}
        aria-pressed={hidden}
        className="absolute top-1 right-1 grid size-10 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Icon className="size-5" aria-hidden />
      </button>
      <p className="mt-1 font-display text-3xl font-semibold leading-none">{hidden ? "••••" : value}</p>
      <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{note}</p>
    </div>
  );
}
