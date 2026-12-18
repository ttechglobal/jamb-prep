"use client";

import Link from "next/link";
import { Download, X } from "lucide-react";
import { useEffect, useState } from "react";
import { usePwa } from "@/components/pwa/pwa-provider";

const KEY = "jp:install-banner:v1";

/**
 * A closable nudge to install, for a student who has not. It leads to /install. When the mobile app launches, change
 * the text to "Download the app to practise offline" and point `href` at the app's download page.
 */
export function InstallBanner() {
  const { installed, standalone } = usePwa();
  const [closed, setClosed] = useState(true);

  useEffect(() => {
    let was = false;
    try {
      was = !!localStorage.getItem(KEY);
    } catch {}
    // Read after the first render: storage only exists in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setClosed(was);
  }, []);

  if (closed || installed || standalone) return null;

  return (
    <section aria-label="Install JAMB Prep" className="game-card flex items-center gap-3 p-3 pl-4">
      <Download className="size-5 shrink-0 text-primary" aria-hidden />
      <Link href="/install" className="min-w-0 flex-1 text-sm font-semibold leading-snug">
        Install JAMB Prep on your device
      </Link>
      <button
        type="button"
        aria-label="Close"
        className="grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted"
        onClick={() => {
          try {
            localStorage.setItem(KEY, "1");
          } catch {}
          setClosed(true);
        }}
      >
        <X className="size-5" aria-hidden />
      </button>
    </section>
  );
}
