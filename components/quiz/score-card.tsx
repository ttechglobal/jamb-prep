"use client";

import { Copy, Download, ImageDown, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { mockLink, useInviteCode } from "@/components/quiz/mock-invite";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { whatsappShare } from "@/lib/community/links";
import { monthlyMock } from "@/lib/quiz/monthly";

export interface ScoreCardData {
  title: string;
  name: string;
  course?: string | null;
  score: number;
  rank: number;
}

const GREEN = "#14532D";
const GOLD = "#FBBF24";

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const image = new Image();
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = src;
  });

/** Where a friend goes to beat the score: the mock that can be taken now, or the mock page when there is none. */
function challengeLink(invite: string | null) {
  const mock = monthlyMock();
  return mock.state === "open" || mock.state === "late" ? mockLink(mock.code, invite) : `${window.location.origin}/mock`;
}

/** A tall picture of the score, sized for a WhatsApp status. */
async function draw({ title, name, course, score, rank }: ScoreCardData) {
  const styles = getComputedStyle(document.body);
  const display = styles.getPropertyValue("--font-display").trim() || styles.fontFamily;
  const sans = styles.fontFamily;
  await Promise.all([document.fonts.load(`700 80px ${display}`), document.fonts.load(`500 40px ${sans}`)]).catch(() => {});
  const logo = await loadImage("/icons/v2/icon-512.png");

  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const c = canvas.getContext("2d")!;

  const box = (x: number, y: number, w: number, h: number, radius: number | number[], fill: string | CanvasGradient) => {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    c.fill();
  };
  /** Shrinks the words until they fit. */
  const text = (value: string, x: number, y: number, size: number, color: string, { font = display, weight = 700, max = 940 } = {}) => {
    let px = size;
    c.font = `${weight} ${px}px ${font}`;
    while (c.measureText(value).width > max && px > 24) {
      px -= 4;
      c.font = `${weight} ${px}px ${font}`;
    }
    c.fillStyle = color;
    c.fillText(value, x, y);
  };

  // The stage.
  const stage = c.createRadialGradient(540, 760, 80, 540, 760, 1100);
  stage.addColorStop(0, "#1F7A43");
  stage.addColorStop(1, "#0F3F22");
  c.fillStyle = stage;
  c.fillRect(0, 0, 1080, 1920);
  c.textAlign = "center";

  // Brand: the logo beside the name.
  c.font = `700 68px ${display}`;
  const jamb = c.measureText("JAMB ").width;
  const prep = c.measureText("Prep").width;
  const left = 540 - (124 + 28 + jamb + prep) / 2;
  if (logo) {
    c.save();
    c.beginPath();
    c.roundRect(left, 80, 124, 124, 28);
    c.clip();
    c.drawImage(logo, left, 80, 124, 124);
    c.restore();
  }
  c.textAlign = "left";
  text("JAMB ", left + 152, 166, 68, "#FFFFFF");
  text("Prep", left + 152 + jamb, 166, 68, GOLD);
  c.textAlign = "center";

  c.font = `700 40px ${display}`;
  const pill = Math.min(c.measureText(title.toUpperCase()).width + 80, 900);
  box(540 - pill / 2, 262, pill, 80, 40, "rgba(255,255,255,0.12)");
  text(title.toUpperCase(), 540, 316, 40, "#FFFFFF", { max: pill - 60 });

  // The score in a ring that fills out of 400.
  const cy = 730;
  c.lineCap = "round";
  c.lineWidth = 36;
  c.strokeStyle = "rgba(255,255,255,0.14)";
  c.beginPath();
  c.arc(540, cy, 310, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = GOLD;
  c.beginPath();
  c.arc(540, cy, 310, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.min(Math.max(score, 1), 400)) / 400);
  c.stroke();
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.arc(540, cy, 262, 0, Math.PI * 2);
  c.fill();
  text("I SCORED", 540, cy - 120, 40, "#55655C");
  text(String(score), 540, cy + 80, 230, GREEN, { max: 440 });
  text("out of 400", 540, cy + 158, 46, "#55655C", { font: sans, weight: 600 });

  // Place, sitting on the ring. A crown for the top three.
  const place = rank <= 3 ? `${["1st", "2nd", "3rd"][rank - 1]} place` : `#${rank} on the leaderboard`;
  c.font = `700 52px ${display}`;
  const ribbon = c.measureText(place).width + 110;
  box(540 - ribbon / 2, 1006, ribbon, 108, 54, GOLD);
  text(place, 540, 1079, 52, "#713F12");
  if (rank <= 3) {
    c.fillStyle = GOLD;
    c.beginPath();
    [[452, 446], [438, 372], [494, 408], [540, 352], [586, 408], [642, 372], [628, 446]].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
  }

  text(name, 540, 1228, 88, "#FFFFFF");
  if (course) text(course, 540, 1294, 44, "#CDE5D6", { font: sans, weight: 500 });

  // A podium standing on the white foot, as on the leaderboard.
  const floor = 1560;
  const steps: [number, number, string, string][] = [
    [240, 110, "#E9EFEB", "2"],
    [450, 180, GOLD, "1"],
    [660, 80, "#FDBA74", "3"],
  ];
  for (const [x, h, colour, label] of steps) {
    box(x, floor - h, 180, h, [24, 24, 0, 0], colour);
    text(label, x + 90, floor - h / 2 + 22, 60, GREEN);
  }
  box(0, floor, 1080, 1920 - floor, 0, "#FFFFFF");
  text("Think you can beat me?", 540, 1672, 68, GREEN);
  box(140, 1718, 800, 110, 55, GREEN);
  text(challengeLink(null).replace(/^https?:\/\//, ""), 540, 1788, 42, "#FFFFFF", { max: 720 });
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement) => new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));

interface ShareProps {
  /** The student's own score, when they have one. Without it only the link is shared. */
  card?: ScoreCardData | null;
  /** The words and address to send. */
  message?: string;
  path?: string;
}

function ShareBody({ card, message, path = "/mock" }: ShareProps) {
  const [picture, setPicture] = useState<{ url: string; file: File } | null>(null);
  const [failed, setFailed] = useState(false);
  const invite = useInviteCode();
  // A score is a challenge, so it leads to the paper itself. Without one, only the leaderboard is shared.
  const url = card ? challengeLink(invite) : `${window.location.origin}${path}`;
  const words = message ?? (card ? `I scored ${card.score}/400 in the JAMB Prep mock. Think you can beat me? Take it free:` : "JAMB Prep mock leaderboard:");
  const caption = `${words} ${url}`;

  /** A status may drop the words that come with a picture, so they are copied to be pasted. */
  const copyCaption = () => navigator.clipboard?.writeText(caption).then(() => true, () => false) ?? Promise.resolve(false);

  useEffect(() => {
    if (!card) return;
    let gone = false;
    draw(card)
      .then(async (canvas) => {
        const blob = await toBlob(canvas);
        if (!blob) throw new Error("no picture");
        if (!gone) setPicture({ url: canvas.toDataURL("image/png"), file: new File([blob], "my-jamb-prep-scorecard.png", { type: "image/png" }) });
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
    // The card's figures, not the object, say when to draw again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card?.title, card?.name, card?.course, card?.score, card?.rank]);

  async function whatsapp() {
    // Phones can hand the picture itself to WhatsApp; elsewhere only the words and link go.
    if (picture && navigator.canShare?.({ files: [picture.file] })) {
      // Not awaited: the share sheet must open from this tap.
      void copyCaption();
      await navigator.share({ files: [picture.file], text: caption }).catch(() => {});
    } else {
      window.open(whatsappShare(caption), "_blank", "noopener,noreferrer");
    }
  }

  function download() {
    if (!picture) return;
    void copyCaption().then((copied) => toast.success(copied ? "Saved, and the caption is copied. Paste it on your status." : "Scorecard saved."));
    Object.assign(document.createElement("a"), { href: picture.url, download: picture.file.name }).click();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied.");
    } catch {
      toast.error("Couldn't copy the link.");
    }
  }

  return (
    <>
      <DialogTitle className="pr-8 font-display text-lg font-semibold">{card ? "My scorecard" : "Share the leaderboard"}</DialogTitle>
      {card ? (
        <div className="mx-auto grid aspect-[9/16] h-[46dvh] max-h-[26rem] place-items-center overflow-hidden rounded-2xl bg-brand-deep">
          {picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture.url} alt={`Scorecard: ${card.score} out of 400`} className="size-full" />
          ) : (
            <p className="px-4 text-center text-white/80">{failed ? "Couldn't make the picture." : "Making your card"}</p>
          )}
        </div>
      ) : null}
      {card ? <p className="rounded-2xl bg-secondary p-3 text-sm wrap-anywhere">{caption}</p> : null}
      <div className="space-y-2">
        <Button type="button" size="xl" className="w-full" disabled={!!card && !picture && !failed} onClick={whatsapp}>
          <MessageCircle aria-hidden /> Share to WhatsApp
        </Button>
        <div className="flex gap-2">
          {card ? (
            <Button type="button" variant="outline" size="lg" className="min-w-0 flex-1" disabled={!picture} onClick={download}>
              <Download aria-hidden /> Download
            </Button>
          ) : null}
          <Button type="button" variant="outline" size="lg" className="min-w-0 flex-1" onClick={copy}>
            <Copy aria-hidden /> Copy link
          </Button>
        </div>
      </div>
    </>
  );
}

/** One share button for the mock: WhatsApp, download the scorecard, or copy the link. */
export function ShareSheet({ trigger, ...props }: ShareProps & { trigger: (open: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {trigger(() => setOpen(true))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-3xl text-foreground">
          <ShareBody {...props} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** `compact` is the short gold button for a bar; `download` the one under a result, `quiet` when it is not the main action. */
export function ShareScoreCard({ data, compact, download, quiet, path }: { data: ScoreCardData; compact?: boolean; download?: boolean; quiet?: boolean; path?: string }) {
  return (
    <ShareSheet
      card={data}
      path={path}
      trigger={(open) => (
        <Button type="button" size="xl" variant={compact || (download && !quiet) ? "gold" : "outline"} className={compact ? "shrink-0 px-4" : "w-full"} onClick={open}>
          <ImageDown aria-hidden />
          {download ? "Download your scorecard" : "My scorecard"}
        </Button>
      )}
    />
  );
}
