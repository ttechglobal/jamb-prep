"use client";

import { Download, Smartphone, WifiOff } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { APK_SIZE, APK_URL, markApkDownloaded } from "@/lib/apk";
import { cn } from "@/lib/utils";

export const APK_STEPS = [
  "Tap Download. The file lands in your phone's Downloads.",
  "Open it. If Android asks, allow installs from your browser, then go back and tap Install.",
  "Open JAMB Prep, then sign up or sign in.",
];

/**
 * The pop-up behind every "get the Android app" button. The app is not on the Play Store yet, so it explains the
 * hand-install in three steps. The download link is a plain file link: no sign-in, nothing sent.
 */
export function ApkDialog({ open, onClose, onDownload }: { open: boolean; onClose: () => void; onDownload?: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className={cn(
          "top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 grid-cols-[minmax(0,1fr)] gap-3 max-h-[92dvh] overflow-y-auto rounded-b-none rounded-t-3xl p-5 pb-6",
          "sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl",
        )}
      >
        <div className="flex items-center gap-3.5 pr-8">
          <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-2xl bg-secondary text-primary">
            <Smartphone className="size-7" strokeWidth={2.2} />
          </span>
          <DialogTitle className="font-display text-xl leading-tight font-semibold">Get the JAMB Prep app</DialogTitle>
        </div>
        <DialogDescription className="flex items-start gap-2 leading-snug">
          <WifiOff className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <span>Download your subjects once and study offline, with no data. For Android phones.</span>
        </DialogDescription>

        <ol className="mt-1 flex flex-col gap-2.5">
          {APK_STEPS.map((s, i) => (
            <li key={s} className="flex items-start gap-3">
              <span aria-hidden className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-sky-soft font-display text-sm font-semibold text-sky">
                {i + 1}
              </span>
              <span className="text-[0.95rem] leading-snug">{s}</span>
            </li>
          ))}
        </ol>

        <a
          href={APK_URL}
          download
          onClick={() => {
            markApkDownloaded();
            onDownload?.();
          }}
          className="mt-2 flex h-13 items-center justify-center gap-2 rounded-2xl border-b-4 border-primary-edge bg-primary font-display text-lg font-semibold text-primary-foreground"
        >
          <Download className="size-5" aria-hidden /> Download{APK_SIZE ? ` · ${APK_SIZE}` : ""}
        </a>
        <p className="text-center text-xs text-muted-foreground">It is not on the Play Store yet, so Android may ask you to confirm.</p>
      </DialogContent>
    </Dialog>
  );
}
