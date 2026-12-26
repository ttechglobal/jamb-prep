"use client";

import { ImageDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export interface ScoreCardData {
  title: string;
  name: string;
  course?: string | null;
  score: number;
  rank: number;
}

/** A tall picture of the score, sized for a WhatsApp status. */
function draw({ title, name, course, score, rank }: ScoreCardData) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const c = canvas.getContext("2d")!;
  const font = getComputedStyle(document.body).fontFamily;
  const text = (value: string, y: number, size: number, color: string, weight = 700) => {
    c.fillStyle = color;
    let px = size;
    c.font = `${weight} ${px}px ${font}`;
    while (c.measureText(value).width > 940 && px > 24) {
      px -= 4;
      c.font = `${weight} ${px}px ${font}`;
    }
    c.fillText(value, 540, y);
  };

  c.fillStyle = "#14532D";
  c.fillRect(0, 0, 1080, 1920);
  c.textAlign = "center";
  text("JAMB Prep", 220, 72, "#FFFFFF");
  text(title, 310, 52, "#FACC15");
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.roundRect(90, 450, 900, 900, 48);
  c.fill();
  text("I scored", 600, 60, "#4B5563", 500);
  text(String(score), 920, 340, "#14532D");
  text("out of 400", 1020, 56, "#4B5563", 500);
  text(`Position ${rank}`, 1180, 72, "#15803D");
  text(name, 1500, 76, "#FFFFFF");
  if (course) text(course, 1580, 48, "#CDE5D6", 500);
  text("Can you beat me?", 1720, 60, "#FACC15");
  text(`${window.location.host}/mock`, 1810, 44, "#FFFFFF", 500);
  return canvas;
}

export function ShareScoreCard({ data }: { data: ScoreCardData }) {
  const [busy, setBusy] = useState(false);

  async function share() {
    setBusy(true);
    try {
      const blob = await new Promise<Blob | null>((done) => draw(data).toBlob(done, "image/png"));
      if (!blob) throw new Error("no picture");
      const file = new File([blob], "my-jamb-prep-mock-score.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(blob);
        const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
        a.click();
        URL.revokeObjectURL(url);
        toast.success("Picture saved. Post it on your status.");
      }
    } catch (err) {
      // Closing the share sheet is not a failure.
      if (!(err instanceof Error && err.name === "AbortError")) toast.error("Couldn't make the picture. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" size="xl" variant="outline" className="w-full" disabled={busy} onClick={share}>
      {busy ? <Loader2 className="animate-spin" aria-hidden /> : <ImageDown aria-hidden />}
      Share my score card
    </Button>
  );
}
