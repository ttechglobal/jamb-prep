import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { MockHome } from "@/components/quiz/mock-home";

export const metadata: Metadata = {
  title: "Monthly JAMB mock and ranking",
  description: "Take the monthly JAMB mock on JAMB Prep, scored out of 400, and see where you rank.",
  alternates: { canonical: "/mock" },
};

export default function Page() {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-xl px-4 pb-10 pt-6">
      <Logo />
      <main className="mt-6 space-y-3">
        <MockHome base="/quiz" />
        <Link href="/start" className="block min-h-11 py-2 text-center font-display font-semibold text-primary">
          Practise on JAMB Prep
        </Link>
      </main>
    </div>
  );
}
