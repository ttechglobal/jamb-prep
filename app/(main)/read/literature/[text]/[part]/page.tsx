"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { Zap } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { PracticeButtons, PremiumText } from "@/components/literature/literature-ui";
import { LessonDeck, Points, prose, Terms, type DeckSlide } from "@/components/reading/deck";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePremium } from "@/hooks/use-premium";
import { useAppState } from "@/lib/app-state";
import { findText, isPartOpen, type LiteratureContent, type LiteraturePart, type LiteraturePartRow } from "@/lib/literature";
import { finishLiteraturePart, getLiteratureList, getLiteraturePart } from "@/lib/literature/client";
import { cn } from "@/lib/utils";

export default function LiteraturePartPage() {
  const { text, part } = useParams<{ text: string; part: string }>();
  const found = findText(text);
  if (!found) notFound();
  // A new part starts from the beginning.
  return <Part key={`${text}-${part}`} text={text} name={found.title} number={Number(part)} />;
}

function Part({ text, name, number }: { text: string; name: string; number: number }) {
  const premium = usePremium();
  const open = isPartOpen(text, number, premium);
  const [parts, setParts] = useState<LiteraturePartRow[] | null>(null);
  const [part, setPart] = useState<LiteraturePart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const back = `/read/literature/${text}`;

  useEffect(() => {
    let live = true;
    getLiteratureList(text)
      .then((p) => live && setParts(p))
      .catch(() => live && setError("network"));
    if (open && Number.isInteger(number)) {
      getLiteraturePart(text, number)
        .then((p) => live && setPart(p))
        .catch((e: Error) => live && setError(e.message));
    }
    return () => {
      live = false;
    };
  }, [text, number, open]);

  const row = parts?.find((p) => p.part === number);

  if (parts && !row) return <Notice title="There is no such part" back={back} />;
  if ((!open || error === "premium_required") && row) return <PremiumText title={row.title} back={back} />;
  if (error) return <Notice title="Couldn't load these notes" back={back}>Check your connection and try again.</Notice>;
  if (!part) {
    return (
      <div className="mx-auto max-w-2xl space-y-3" aria-busy="true" aria-label="Loading the notes">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  return <Reader text={text} name={name} part={part} next={parts?.find((p) => p.part === number + 1) ?? null} />;
}

/** What happens, one card a scene, then the key points a card at a time. */
function slidesOf(c: LiteratureContent): DeckSlide[] {
  const slides: DeckSlide[] = c.story.map((s) => ({ heading: s.heading, body: <p className={cn(prose, "whitespace-pre-line")}>{s.text}</p> }));
  slides.push({ heading: "Remember these", body: <Points items={c.points} /> });
  slides.push({ heading: "Who is who", body: <Terms rows={c.who.map((w) => [w.name, w.what])} /> });
  if (c.sayings?.length) {
    slides.push({
      heading: c.sayingsTitle ?? "Who said it",
      body: (
        <ul className="flex flex-col gap-5">
          {c.sayings.map((s) => (
            <li key={s.line}>
              <p className="font-serif text-[1.08rem] leading-relaxed whitespace-pre-line italic">{s.line.startsWith("“") ? s.line : `“${s.line}”`}</p>
              <p className="mt-1 leading-snug">
                <span className="font-bold">{s.who}.</span> <span className="text-muted-foreground">{s.meaning}</span>
              </p>
            </li>
          ))}
        </ul>
      ),
    });
  }
  if (c.words?.length) slides.push({ heading: "Hard words", body: <Terms rows={c.words.map((w) => [w.word, w.meaning])} /> });
  if (c.themes?.length) slides.push({ heading: "Themes", body: <Terms rows={c.themes.map((t) => [t.name, t.text])} /> });
  if (c.devices?.length) {
    slides.push({
      heading: "Figures of speech",
      body: (
        <ul className="flex flex-col gap-4">
          {c.devices.map((d) => (
            <li key={d.example} className="leading-relaxed">
              <p className="font-display text-lg font-semibold">{d.name}</p>
              <p className="font-serif italic">{d.example}</p>
              <p className="text-muted-foreground">{d.note}</p>
            </li>
          ))}
        </ul>
      ),
    });
  }
  return slides;
}

function Reader({ text, name, part, next }: { text: string; name: string; part: LiteraturePart; next: LiteraturePartRow | null }) {
  const premium = usePremium();
  const { progress, setProgress } = useAppState();
  const [award, setAward] = useState(0);
  const [queued, setQueued] = useState(false);
  const back = `/read/literature/${text}`;

  function finish(correct: number) {
    void finishLiteraturePart(text, part.part, correct).then((r) => {
      if (r?.queued) setQueued(true);
      if (!r || r.awarded <= 0) return;
      setAward(r.awarded);
      setProgress({ ...progress, xp: progress.xp + r.awarded });
    });
  }

  return (
    <LessonDeck
      closeHref={back}
      eyebrow={name}
      title={part.title}
      slides={slidesOf(part.content)}
      questions={part.checks}
      xp={20}
      onFinish={finish}
      note={
        award > 0 ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gold-soft px-4 py-1.5 font-display text-xl font-semibold text-gold-ink">
            <Zap className="size-5 fill-gold text-gold-edge" aria-hidden />+{award} XP
          </p>
        ) : queued ? (
          <p className="mt-3 text-sm text-muted-foreground">Your XP will be added when you&apos;re online.</p>
        ) : null
      }
      after={
        <>
          <p className="font-display font-semibold">Practise this part</p>
          <PracticeButtons slug={text} set={part.part} />
          {next ? (
            <Link href={`${back}/${next.part}`} className={cn(buttonVariants({ variant: "gold", size: "xl" }), "w-full")}>
              {isPartOpen(text, next.part, premium) ? `Next: ${next.title}` : `${next.title} (Premium)`}
            </Link>
          ) : null}
          <Link href={back} className={cn(buttonVariants({ variant: "outline", size: "xl" }), "w-full")}>
            All parts
          </Link>
        </>
      }
    />
  );
}

function Notice({ title, back, children }: { title: string; back: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md pt-12 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children ? <p className="mt-2 text-muted-foreground">{children}</p> : null}
      <Link href={back} className={cn(buttonVariants({ size: "xl" }), "mt-5 w-full")}>
        All parts
      </Link>
    </div>
  );
}
