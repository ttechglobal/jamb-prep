import Link from "next/link";
import { ChevronRight, Crown } from "lucide-react";
import { PriceLine } from "@/components/premium/price";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The gold card that offers Premium: what it opens here, the price, one button. Client screens only (reads the clock). */
export function PremiumCard({ title, children, footer, className }: { title: string; children: React.ReactNode; footer?: React.ReactNode; className?: string }) {
  return (
    <section aria-label="Premium" className={cn("game-card border-gold bg-gold-soft p-4", className)}>
      <p className="flex items-center gap-2.5 font-display text-lg font-semibold text-gold-ink">
        <Crown className="size-5.5 shrink-0 fill-gold" aria-hidden /> {title}
      </p>
      <p className="mt-1.5 mb-2.5 text-sm text-gold-ink">{children}</p>
      <PriceLine />
      <Link href="/upgrade" className={buttonVariants({ size: "xl", className: "mt-2.5 w-full" })}>
        Get Premium
      </Link>
      {footer}
    </section>
  );
}

/** The quiet one-line version. */
export function PremiumLine({ children, href = "/upgrade" }: { children: React.ReactNode; href?: string }) {
  return (
    <Link href={href} className="game-card game-tap flex items-center gap-2.5 border-gold bg-gold-soft px-3 py-2.5 text-gold-ink">
      <Crown className="size-5 shrink-0 fill-gold" aria-hidden />
      <span className="min-w-0 flex-1 text-[0.8rem] leading-snug font-bold">{children}</span>
      <ChevronRight className="size-4 shrink-0" aria-hidden />
    </Link>
  );
}
