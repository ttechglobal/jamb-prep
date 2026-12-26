import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MockHome } from "@/components/quiz/mock-home";

export const metadata: Metadata = { title: "Mock ranking" };

export default function Page() {
  return (
    <div className="mx-auto max-w-xl">
      <Link href="/leaderboard" className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Ranks
      </Link>
      <MockHome base="/community" />
    </div>
  );
}
