import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PriceText } from "@/components/premium/price";
import { FREE_CHAPTERS, NOVEL_COVER, NOVEL_TITLE, type NovelChapterRow } from "@/lib/novel";
import { cn } from "@/lib/utils";

/** The book's cover. The service worker keeps the file on the device after the first visit (public/sw.js). */
export function BookMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a plain file, so the service worker can keep it
    <img
      src={NOVEL_COVER}
      alt={`${NOVEL_TITLE} cover`}
      width={54}
      height={80}
      decoding="async"
      className={cn("h-[80px] w-[54px] shrink-0 rounded-md bg-gold object-cover shadow-md ring-1 ring-black/10", className)}
    />
  );
}

/** The novel's card on the Study page, under the subjects. */
export function NovelCard({ chapters, premium }: { chapters: NovelChapterRow[] | null; premium: boolean }) {
  const total = chapters?.length ?? 0;
  const finished = chapters?.filter((c) => c.best !== null).length ?? 0;
  const line = finished > 0 || premium ? `${finished} of ${total} chapters finished` : `Chapters 1 and ${FREE_CHAPTERS} are free`;
  return (
    <Link
      href="/read/novel"
      className="flex items-center gap-3.5 rounded-3xl border-b-[6px] border-[#1E3A8A] bg-[#1D4ED8] p-3.5 text-white transition focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-0.5 lg:max-w-2xl"
    >
      <BookMark />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold tracking-wide text-[#DBEAFE]">JAMB NOVEL · USE OF ENGLISH</span>
        <span className="mt-0.5 block font-display text-xl leading-tight font-semibold">{NOVEL_TITLE}</span>
        <span className="block min-h-4 text-xs font-bold">{chapters ? line : ""}</span>
        <span aria-hidden className="mt-2 block h-2 overflow-hidden rounded-full bg-white/30">
          <span className="block h-full rounded-full bg-gold" style={{ width: `${total ? (finished / total) * 100 : 0}%` }} />
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0" aria-hidden />
    </Link>
  );
}

export function PremiumChapter({ title }: { title: string }) {
  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="mt-6 text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-muted-foreground">
        Chapters 1 and {FREE_CHAPTERS} are free. Premium opens the rest, with their key points and questions.
      </p>
      <section className="game-card mt-5 border-gold/60 bg-gold-soft p-4 text-gold-ink">
        <p className="font-display text-xl font-semibold">Finish the whole novel</p>
        <p className="mt-2 font-display text-lg font-semibold">
          <PriceText />
        </p>
        <Link href="/upgrade" className={cn(buttonVariants({ size: "xl" }), "mt-3 w-full")}>
          Get Premium
        </Link>
      </section>
      <Link href="/read/novel" className={cn(buttonVariants({ variant: "outline", size: "xl" }), "mt-4 w-full")}>
        Not now
      </Link>
    </div>
  );
}
