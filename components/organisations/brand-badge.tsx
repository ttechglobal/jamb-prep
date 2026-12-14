import type { OrganisationPage } from "@/lib/organisations/client";
import { cn } from "@/lib/utils";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((word) => word[0].toUpperCase())
    .join("");

/** The organisation's logo, or its initials when none has been added. */
export function BrandBadge({ page, className }: { page: Pick<OrganisationPage, "name" | "logo">; className?: string }) {
  return (
    <span className={cn("grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white", !page.logo && "border-b-4 border-gold-edge bg-gold", className)}>
      {page.logo ? (
        // A small picture already in the page's data, so there is nothing for next/image to fetch or resize.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={page.logo} alt="" className="size-full object-contain" />
      ) : (
        <span aria-hidden className="font-display text-lg font-semibold text-gold-ink">{initials(page.name)}</span>
      )}
    </span>
  );
}
