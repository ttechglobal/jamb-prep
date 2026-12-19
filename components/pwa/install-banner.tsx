"use client";

import Link from "next/link";
import { Download, X } from "lucide-react";
import { useEffect, useState } from "react";
import { usePwa } from "@/components/pwa/pwa-provider";
import { buttonVariants } from "@/components/ui/button";
import { useApkOffer } from "@/hooks/use-apk";
import { apkDownloaded } from "@/lib/apk";
import { cn } from "@/lib/utils";

const KEY = "jp:install-banner:v1";

/**
 * A closable nudge to install, for a student who has not. On Android it offers the app and goes to /install, until the
 * file has been downloaded on this device. Elsewhere its button opens the browser's install dialog when it has one,
 * otherwise /install.
 */
export function InstallBanner() {
  const { installed, standalone, canInstall, install } = usePwa();
  const apk = useApkOffer();
  const [closed, setClosed] = useState(true);

  useEffect(() => {
    let was = false;
    try {
      was = !!localStorage.getItem(KEY) || apkDownloaded();
    } catch {}
    // Read after the first render: storage only exists in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setClosed(was);
  }, []);

  if (closed || (!apk && (installed || standalone))) return null;

  return (
    <section aria-label="Install JAMB Prep" className="game-card flex items-center gap-3 p-3 pl-4">
      <Download className="size-5 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 text-sm font-semibold leading-snug">
        {apk ? "Download the app to practise offline" : "Install JAMB Prep on your device"}
      </span>
      {/* Where the browser offers its own install dialog, open it; elsewhere (an iPhone) the page shows the steps. */}
      {canInstall && !apk ? (
        <button type="button" onClick={() => void install()} className={cn(buttonVariants({ size: "default" }), "h-9 shrink-0 px-4")}>
          Install
        </button>
      ) : (
        <Link href="/install" className={cn(buttonVariants({ size: "default" }), "h-9 shrink-0 px-4")}>
          {apk ? "Download" : "Install"}
        </Link>
      )}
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
