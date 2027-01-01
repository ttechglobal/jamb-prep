"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Sheet, chunky } from "@/components/shorts/parts";
import { shareImage } from "@/components/shorts/share-image";
import { track } from "@/lib/analytics";
import { shareCode } from "@/lib/shorts/client";
import type { PublicQuestion } from "@/lib/types";

export function ShareSheet({ question, onClose }: { question: PublicQuestion; onClose: () => void }) {
  // Made when the sheet opens: a phone only lets a page share straight after a tap, with no wait in between.
  const [ready, setReady] = useState<{ link: string; file: File; preview: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    let preview = "";
    (async () => {
      try {
        const link = `${window.location.origin}/q/${await shareCode(question.id)}`;
        const blob = await shareImage(question, link);
        if (!live) return;
        preview = URL.createObjectURL(blob);
        setReady({ link, file: new File([blob], "jambprep-question.png", { type: "image/png" }), preview });
      } catch (e) {
        if (live) setFailed(e instanceof Error ? e.message : "Couldn't make the picture.");
      }
    })();
    return () => {
      live = false;
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [question]);

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied");
      void track("shorts_share", { by: "link" });
    } catch {
      toast.error(`Couldn't copy. The link is ${link}`);
    }
  };

  const share = async () => {
    if (!ready) return;
    const data = { files: [ready.file], text: `Can you get this one? ${ready.link}` };
    if (navigator.canShare?.(data)) {
      try {
        await navigator.share(data);
        void track("shorts_share", { by: "share" });
      } catch {
        // The student closed the share menu.
      }
      return;
    }
    // A computer has no share menu for pictures: save it, and copy the link to go with it.
    const a = document.createElement("a");
    a.href = ready.preview;
    a.download = ready.file.name;
    a.click();
    await copy(ready.link);
  };

  return (
    <Sheet title="Share this question" onClose={onClose}>
      <div className="flex flex-col items-center gap-3">
        <div className="aspect-[9/16] w-56 shrink-0 overflow-hidden rounded-[1.125rem] bg-[#E9EFEB] shadow-lg">
          {ready ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ready.preview} alt="The picture that will be shared" className="size-full" />
          ) : (
            <p role="status" className="grid size-full place-items-center px-4 text-center text-sm font-semibold text-[#55655C]">
              {failed ?? "Making your picture…"}
            </p>
          )}
        </div>
        <div className="flex w-full flex-col gap-2">
          <button type="button" onClick={share} disabled={!ready} className={chunky("green")}>
            Share to WhatsApp
          </button>
          <button type="button" onClick={() => ready && copy(ready.link)} disabled={!ready} className={chunky("white", "border-2 border-b-[5px]")}>
            Copy link
          </button>
        </div>
      </div>
    </Sheet>
  );
}
