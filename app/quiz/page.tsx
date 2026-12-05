import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { JoinQuizForm } from "@/components/quiz/join-form";

export const metadata: Metadata = { title: "Join a quiz or mock" };

export default function JoinByCodePage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6">
      <Logo />
      <main className="flex flex-1 flex-col justify-center">
        <div className="game-card space-y-4 p-6">
          <h1 className="text-2xl font-semibold">Join a quiz or mock</h1>
          <p className="text-sm text-muted-foreground">Type the code your community shared.</p>
          <JoinQuizForm />
        </div>
      </main>
    </div>
  );
}
