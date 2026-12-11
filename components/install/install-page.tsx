"use client";

import Link from "next/link";
import { Bell, Check, Download, EllipsisVertical, Monitor, Plus, Share, Smartphone, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { ApkDialog } from "@/components/apk/apk-dialog";
import { usePwa } from "@/components/pwa/pwa-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { useApkOffer } from "@/hooks/use-apk";
import { trackDaily } from "@/lib/analytics";
import { HOME_HREF } from "@/lib/path/flag";
import { cn } from "@/lib/utils";

type Device = "iphone" | "android" | "computer";

const WHY = [
  { icon: Zap, text: "Open JAMB Prep in one tap from your home screen. No searching for the link." },
  { icon: Bell, text: "Get a daily reminder so you practise every day, not just when you remember." },
  { icon: Smartphone, text: "It fills the whole screen, like any other app on your phone." },
];

/**
 * The one place to send a student who should install. Today it installs the web app; when the mobile app is ready,
 * its download buttons go into the "Mobile app" card below. Rules in ../jambprep-design/install/SPEC.md.
 */
export function InstallPage() {
  const pwa = usePwa();
  const apk = useApkOffer();
  const [device, setDevice] = useState<Device | null>(null);
  const [apkOpen, setApkOpen] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    // The device is only known in the browser, so it is read after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDevice(ios ? "iphone" : /android/i.test(ua) ? "android" : "computer");
    trackDaily("install_step", { step: "page" });
  }, []);

  const shown: Device = device ?? "android";

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-4xl font-semibold leading-tight text-balance">Put JAMB Prep on your phone</h1>
        <p className="mt-2 text-lg text-muted-foreground text-pretty">Students who open it from their home screen practise more. It takes about ten seconds.</p>
      </div>

      <ul className="flex flex-col gap-3">
        {WHY.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-3">
            <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
              <Icon className="size-5" />
            </span>
            <span className="pt-1 leading-snug">{text}</span>
          </li>
        ))}
      </ul>

      <section className="game-card p-5" aria-labelledby="web-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="web-title" className="font-display text-xl font-semibold">
            Web app
          </h2>
          <span className="rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-primary">Available now</span>
        </div>

        {pwa.installed ? (
          <div className="mt-4 flex flex-col gap-3">
            <p className="flex items-center gap-2 font-medium">
              <Check className="size-5 text-primary" aria-hidden /> JAMB Prep is on this device.
            </p>
            <p className="text-sm text-muted-foreground">
              {pwa.standalone ? "You are using it now." : "Open it from your home screen. Tapping the icon is the quickest way in."}
            </p>
            <Link href={HOME_HREF} className={cn(buttonVariants({ size: "xl" }), "w-full")}>
              Start practising
            </Link>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            {pwa.canInstall ? (
              <Button size="xl" className="w-full" onClick={pwa.install}>
                <Download aria-hidden /> Install now
              </Button>
            ) : null}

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
              ) : shown === "android" ? (
                <>
                  <Step n={1}>
                    Open this page in <b>Chrome</b>.
                  </Step>
                  <Step n={2}>
                    Tap the menu <EllipsisVertical className="inline size-4 align-text-bottom" aria-label="three dots" /> at the top right.
                  </Step>
                  <Step n={3}>
                    Tap <b>Install app</b> (or <b>Add to Home screen</b>), then <b>Install</b>.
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
            <p className="text-sm text-muted-foreground">Then look for the JAMB Prep icon on your home screen.</p>
          </div>
        )}
      </section>

      <section className="game-card p-5" aria-labelledby="app-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="app-title" className="font-display text-xl font-semibold">
            Mobile app
          </h2>
          {apk ? (
            <span className="rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-primary">Android</span>
          ) : (
            <span className="rounded-full bg-gold-soft px-3 py-1 text-sm font-semibold text-gold-ink">Coming soon</span>
          )}
        </div>
        <p className="mt-3 text-muted-foreground">
          The JAMB Prep app for Android and iPhone is on its way. Download your subjects once and practise with no data. Until then, the web app above does the job.
        </p>
        {apk ? (
          <>
            <Button variant="outline" size="lg" className="mt-4 w-full" onClick={() => setApkOpen(true)}>
              Get the Android app
            </Button>
            <ApkDialog open={apkOpen} onClose={() => setApkOpen(false)} />
          </>
        ) : null}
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
