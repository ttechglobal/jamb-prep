import type { Metadata } from "next";

/** Sponsor links are sent by hand, so search engines are asked to leave them alone. */
export const metadata: Metadata = {
  title: "Prepare for JAMB with your organisation",
  description: "Join JAMB Prep through your organisation's link.",
  robots: { index: false, follow: false },
};

export default function OrganisationLayout({ children }: { children: React.ReactNode }) {
  return children;
}
