import Link from "next/link";
import { ChevronRight, Drama, Lock } from "lucide-react";
import { PriceText } from "@/components/premium/price";
import { buttonVariants } from "@/components/ui/button";
import { SET_TEXTS } from "@/lib/literature";
import { cn } from "@/lib/utils";

/** The card on the Read page, shown to students who take Literature in English. */
export function LiteratureCard() {
  return (
    <Link
      href="/read/literature"
      className="flex items-center gap-3.5 rounded-3xl border-b-[6px] border-[#4C1D95] bg-[#6D28D9] p-3.5 text-white transition focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-0.5 lg:max-w-2xl"
    >
      <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/20">
        <Drama className="size-7" strokeWidth={2.2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold tracking-wide text-[#EDE9FE]">LITERATURE IN ENGLISH</span>
        <span className="mt-0.5 block font-display text-xl leading-tight font-semibold">Set texts</span>
        <span className="block text-xs font-bold">The {SET_TEXTS.length} plays, novels and poems for 2027</span>
      </span>
      <ChevronRight className="size-5 shrink-0" aria-hidden />
    </Link>
  );
}

export function PremiumText({ title, back }: { title: string; back: string }) {
  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="mt-6 text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-muted-foreground">Start here and Act 1 are free. Premium opens the other acts and practice on the whole play.</p>
      <section className="game-card mt-5 border-gold/60 bg-gold-soft p-4 text-gold-ink">
        <Lock className="mx-auto size-6" aria-hidden />
        <p className="mt-1 font-display text-xl font-semibold">Finish the whole play</p>
        <p className="mt-2 font-display text-lg font-semibold">
          <PriceText />
        </p>
        <Link href="/upgrade" className={cn(buttonVariants({ size: "xl" }), "mt-3 w-full")}>
          Get Premium
        </Link>
      </section>
      <Link href={back} className={cn(buttonVariants({ variant: "outline", size: "xl" }), "mt-4 w-full")}>
        Not now
      </Link>
    </div>
  );
}

/** "5 questions" and "10 questions". `set` is the part number, or "all" for the whole text. */
export function PracticeButtons({ slug, set }: { slug: string; set: number | "all" }) {
  return (
    <div className="flex gap-2">
      {[5, 10].map((n) => (
        <Link key={n} href={`/read/literature/${slug}/practice/${set}-${n}`} className={cn(buttonVariants({ variant: "outline", size: "xl" }), "flex-1")}>
          {n} questions
        </Link>
      ))}
    </div>
  );
}
