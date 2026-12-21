"use client";

import Link from "next/link";
import { Check, Download, Monitor, Plus, Share } from "lucide-react";
import { useEffect, useState } from "react";
import { APK_STEPS } from "@/components/apk/apk-dialog";
import { usePwa } from "@/components/pwa/pwa-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { trackDaily } from "@/lib/analytics";
import { APK_READY, APK_SCAN_IMAGE, APK_SIZE, APK_URL, markApkDownloaded } from "@/lib/apk";
import { HOME_HREF } from "@/lib/path/flag";
import { cn } from "@/lib/utils";

type Device = "iphone" | "android" | "computer";

/**
 * The one place to send a student who should install: the app file on Android, the web app everywhere else.
 * Rules in ../jambprep-design/install/SPEC.md.
 */
export function InstallPage() {
  const pwa = usePwa();
  const [device, setDevice] = useState<Device | null>(null);

  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    // The device is only known in the browser, so it is read after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDevice(ios ? "iphone" : /android/i.test(ua) ? "android" : "computer");
    trackDaily("install_step", { step: "page" });
  }, []);

  const shown: Device = device ?? "android";
  const download = shown === "android" && APK_READY;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-4xl font-semibold leading-tight text-balance">Install JAMB Prep</h1>
        <p className="mt-2 text-lg text-muted-foreground text-pretty">Put it on your device and start practising.</p>
      </div>

      <section className="game-card flex flex-col gap-4 p-5" aria-label="Install">
        <div role="tablist" aria-label="Your device" className="flex gap-1 rounded-xl bg-muted p-1">
          {(
            [
              ["iphone", "iPhone"],
              ["android", "Android"],
              ["computer", "Computer"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={shown === id}
              onClick={() => setDevice(id)}
              className={cn(
                "h-10 flex-1 rounded-lg font-display font-semibold transition-colors",
                shown === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {download ? (
          <>
            <a href={APK_URL} download onClick={markApkDownloaded} className={cn(buttonVariants({ size: "xl" }), "w-full")}>
              <Download aria-hidden /> Download app{APK_SIZE ? ` · ${APK_SIZE}` : ""}
            </a>
            {APK_SCAN_IMAGE ? (
              <figure className="flex flex-col gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={APK_SCAN_IMAGE} alt="Virus scan result for the JAMB Prep app: no threats found" className="w-full rounded-xl border" />
                <figcaption className="text-center text-sm text-muted-foreground">Scanned and safe to install.</figcaption>
              </figure>
            ) : null}
            <ol className="flex flex-col gap-3">
              {APK_STEPS.map((text, i) => (
                <Step key={text} n={i + 1}>
                  {text}
                </Step>
              ))}
            </ol>
            <details className="rounded-xl border bg-card p-4 text-[0.95rem] leading-snug">
              <summary className="cursor-pointer font-medium">Says &ldquo;App not installed&rdquo;?</summary>
              <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-muted-foreground">
                <li>
                  The file may not have downloaded fully. Delete it from your Downloads, then download it again on <b>Wi-Fi</b> using <b>Chrome</b>. Do not
                  use a copy forwarded on WhatsApp.
                </li>
                <li>
                  Check that you have about <b>100 MB</b> of free space.
                </li>
                <li>
                  If JAMB Prep is already on your phone, <b>uninstall it first</b>, then install again.
                </li>
                <li>
                  If Google Play Protect warns you, tap <b>More details</b>, then <b>Install anyway</b>.
                </li>
                <li>
                  The app needs <b>Android 7 or newer</b>. On an older phone, use the browser version instead.
                </li>
              </ul>
            </details>
            {pwa.canInstall ? (
              <Button variant="ghost" size="lg" className="w-full" onClick={pwa.install}>
                Install the browser version instead
              </Button>
            ) : null}
          </>
        ) : pwa.installed ? (
          <>
            <p className="flex items-center gap-2 font-medium">
              <Check className="size-5 text-primary" aria-hidden /> JAMB Prep is on this device.
            </p>
            <Link href={HOME_HREF} className={cn(buttonVariants({ size: "xl" }), "w-full")}>
              Start practising
            </Link>
          </>
        ) : (
          <>
            {pwa.canInstall ? (
              <Button size="xl" className="w-full" onClick={pwa.install}>
                <Download aria-hidden /> Install now
              </Button>
            ) : null}
            <ol className="flex flex-col gap-3">
              {shown === "iphone" ? (
                <>
                  <Step n={1}>
                    Open this page in <b>Safari</b>.
                  </Step>
                  <Step n={2}>
                    Tap the <Share className="inline size-4 align-text-bottom" aria-label="Share" /> Share button at the bottom of the screen.
                  </Step>
                  <Step n={3}>
                    Scroll down and tap <b>Add to Home Screen</b> <Plus className="inline size-4 align-text-bottom" aria-hidden />, then <b>Add</b>.
                  </Step>
                </>
              ) : (
                <>
                  <Step n={1}>
                    Open this page in <b>Chrome</b> or <b>Edge</b>.
                  </Step>
                  <Step n={2}>
                    Click the <Monitor className="inline size-4 align-text-bottom" aria-hidden /> install icon at the right end of the address bar, or open the browser menu and choose <b>Install JAMB Prep</b>.
                  </Step>
                </>
              )}
            </ol>
          </>
        )}
      </section>

      <p className="text-center text-sm text-muted-foreground">
        Not now?{" "}
        <Link href={HOME_HREF} className="font-semibold text-primary hover:underline">
          Keep practising in the browser
        </Link>
      </p>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-sky-soft font-display text-sm font-semibold text-sky">
        {n}
      </span>
      <span className="leading-snug">{children}</span>
    </li>
  );
}
