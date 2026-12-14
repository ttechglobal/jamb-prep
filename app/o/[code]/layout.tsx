import type { Metadata } from "next";

/** Sponsor links are sent by hand, so search engines are asked to leave them alone. */
export const metadata: Metadata = {
  title: "Your sponsored place on JAMB Prep",
  description: "Join through your sponsor's link and JAMB Prep Premium switches on at once.",
  robots: { index: false, follow: false },
};

export default function OrganisationLayout({ children }: { children: React.ReactNode }) {
  return children;
}
