import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { JoinQuizForm } from "@/components/quiz/join-form";
import { ThisWeekQuiz } from "@/components/quiz/this-week";

export const metadata: Metadata = { title: "Community quiz" };

export default function JoinByCodePage() {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-xl px-4 pb-10 pt-6">
      <Logo />
      <main className="mt-6 space-y-3">
        <header className="rounded-3xl bg-brand-deep p-5 text-white">
          <h1 className="text-2xl font-semibold">300+ Community quiz</h1>
          <p className="mt-1 text-sm text-white/80">A new quiz on what we studied that week. Free to take, and open to your friends.</p>
        </header>
        <ThisWeekQuiz />
        <section aria-label="Join with a code" className="game-card space-y-3 p-4">
          <p className="text-sm text-muted-foreground">Have a code for another quiz or a mock? Type it here.</p>
          <JoinQuizForm />
        </section>
      </main>
    </div>
  );
}
