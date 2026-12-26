import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { MockHome } from "@/components/quiz/mock-home";

export const metadata: Metadata = {
  title: "JAMB mock top scorers (JAMB Prep monthly mock)",
  description: "Top scorers in the JAMB Prep monthly mock, starting December 2026. Take the mock, scored out of 400.",
  alternates: { canonical: "/mock" },
};

export default function Page() {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-xl px-4 pb-10 pt-6">
      <Logo />
      <main className="mt-6">
        <MockHome />
      </main>
    </div>
  );
}
