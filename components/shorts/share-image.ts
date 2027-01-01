import { SUBJECTS } from "@/lib/catalog";
import { MASCOT, SHORTS_BG } from "@/lib/shorts/client";
import type { Block } from "@/lib/content/types";
import type { PublicQuestion } from "@/lib/types";

/** The 9:16 picture of a question, drawn on the phone so nothing is uploaded. Never shows the answer. */

/** The words of a block that reads well as plain text. Null for maths, tables, drawings and the like. */
function plain(blocks: Block[]): string | null {
  const out: string[] = [];
  for (const b of blocks) {
    if (b.type !== "paragraph" && b.type !== "quote") return null;
    let text = "";
    for (const part of b.content) {
      if ("math" in part || part.marks?.some((m) => m !== "bold" && m !== "italic")) return null;
      text += part.text;
    }
    out.push(text);
  }
  return out.join(" ").trim();
}

function lines(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export async function shareImage(question: PublicQuestion, link: string): Promise<Blob> {
  await document.fonts.ready;
  const styles = getComputedStyle(document.documentElement);
  const display = styles.getPropertyValue("--font-display") || "sans-serif";
  const sans = styles.getPropertyValue("--font-sans") || "sans-serif";
  const head = (size: number) => `600 ${size}px ${display}, sans-serif`;
  const body = (size: number) => `600 ${size}px ${sans}, sans-serif`;

  // Drawn at 360x640 and scaled three times, to 1080x1920.
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(3, 3);
  ctx.textBaseline = "top";
  ctx.fillStyle = SHORTS_BG[question.subjectId] ?? "#14532D";
  ctx.fillRect(0, 0, 360, 640);
  ctx.fillStyle = "rgba(255,255,255,.07)";
  for (let y = 20; y < 640; y += 40) {
    for (let x = y % 80 === 20 ? 20 : 60; x < 360; x += 80) {
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.font = head(20);
  ctx.fillStyle = "#fff";
  ctx.fillText("JAMB ", 24, 30);
  const jamb = ctx.measureText("JAMB ").width;
  ctx.fillStyle = "#FBBF24";
  ctx.fillText("Prep", 24 + jamb, 30);

  const subject = SUBJECTS.find((s) => s.id === question.subjectId)?.shortName ?? "";
  ctx.font = head(13);
  const pill = ctx.measureText(subject).width + 24;
  box(ctx, 336 - pill, 26, pill, 26, 13, "#fff");
  ctx.fillStyle = "#17231C";
  ctx.fillText(subject, 348 - pill, 32);

  ctx.fillStyle = "#FBBF24";
  ctx.font = head(30);
  lines(ctx, "Can you get this one?", 200).forEach((l, i) => ctx.fillText(l, 24, 84 + i * 34));
  const mascot = await load(MASCOT.thinking).catch(() => null);
  if (mascot) ctx.drawImage(mascot, 250, 62, 94, (94 * mascot.height) / mascot.width);

  // The question and options, only when all of it can be drawn as words and fits.
  const stem = question.context || question.work ? null : plain(question.stem);
  const options = question.options.map((o) => plain(o.blocks));
  let drawn = false;
  if (stem && options.every((o) => o !== null)) {
    ctx.font = head(21);
    const q = lines(ctx, stem, 312);
    ctx.font = body(15);
    const opts = (options as string[]).map((o) => lines(ctx, o, 250));
    const height = q.length * 27 + 18 + opts.reduce((sum, o) => sum + Math.max(46, o.length * 19 + 18) + 10, 0);
    if (height <= 360 && opts.every((o) => o.length <= 3)) {
      ctx.fillStyle = "#fff";
      ctx.font = head(21);
      q.forEach((l, i) => ctx.fillText(l, 24, 184 + i * 27));
      let y = 184 + q.length * 27 + 18;
      opts.forEach((o, i) => {
        const h = Math.max(46, o.length * 19 + 18);
        box(ctx, 24, y + 4, 312, h, 15, "#C6D2CB");
        box(ctx, 24, y, 312, h, 15, "#fff");
        box(ctx, 34, y + h / 2 - 15, 30, 30, 10, "#E9EFEB");
        ctx.fillStyle = "#17231C";
        ctx.font = head(15);
        ctx.textAlign = "center";
        ctx.fillText(question.options[i].key, 49, y + h / 2 - 8);
        ctx.textAlign = "left";
        ctx.font = body(15);
        o.forEach((l, n) => ctx.fillText(l, 76, y + h / 2 - (o.length * 19) / 2 + n * 19 + 2));
        y += h + 10;
      });
      drawn = true;
    }
  }
  if (!drawn) {
    ctx.fillStyle = "#fff";
    ctx.font = head(30);
    ctx.textAlign = "center";
    lines(ctx, `A ${subject} question is waiting for you`, 290).forEach((l, i) => ctx.fillText(l, 180, 270 + i * 38));
    if (question.topicName) {
      ctx.font = body(16);
      lines(ctx, question.topicName, 290).forEach((l, i) => ctx.fillText(l, 180, 400 + i * 22));
    }
    ctx.textAlign = "left";
  }

  box(ctx, 24, 558, 312, 62, 16, "#FBBF24");
  ctx.fillStyle = "#713F12";
  ctx.textAlign = "center";
  ctx.font = head(17);
  ctx.fillText("Answer it on JAMB Prep", 180, 569);
  ctx.font = body(12);
  ctx.fillText(link.replace(/^https?:\/\//, ""), 180, 595);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/png"));
}
