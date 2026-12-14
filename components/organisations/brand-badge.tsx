import Image from "next/image";
import type { Brand } from "@/lib/organisations/brands";
import { cn } from "@/lib/utils";

/** The organisation's logo, or its initials until we have the file. */
export function BrandBadge({ brand, className }: { brand: Brand; className?: string }) {
  return (
    <span className={cn("grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl border-b-4 border-gold-edge bg-gold font-display text-lg font-semibold text-gold-ink", className)}>
      {brand.logo ? <Image src={brand.logo} alt="" width={96} height={96} className="size-full bg-white object-contain p-1" /> : <span aria-hidden>{brand.initials}</span>}
    </span>
  );
}
