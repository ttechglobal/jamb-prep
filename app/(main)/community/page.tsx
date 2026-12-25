import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { JoinQuizForm } from "@/components/quiz/join-form";
import { ThisWeekQuiz } from "@/components/quiz/this-week";

export const metadata: Metadata = { title: "Community quiz" };

/** The community quiz from inside the app. Shared links use /quiz instead. */
export default function CommunityPage() {
  return (
    <div className="mx-auto max-w-xl space-y-3">
      <Link href="/practice" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> My plan
      </Link>
      <header className="rounded-3xl bg-brand-deep p-5 text-white">
        <h1 className="text-2xl font-semibold">300+ Community quiz</h1>
        <p className="mt-1 text-sm text-white/80">A new quiz on what we studied that week, one subject at a time.</p>
      </header>
      <ThisWeekQuiz base="/community" />
      <section aria-label="Join with a code" className="game-card space-y-3 p-4">
        <p className="text-sm text-muted-foreground">Have a code for another quiz or a mock? Type it here.</p>
        <JoinQuizForm base="/community" />
      </section>
    </div>
  );
}
