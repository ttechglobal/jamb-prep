import type { Metadata } from "next";
import { Suspense } from "react";
import { QuizPage } from "@/components/quiz/quiz-page";

export const metadata: Metadata = { title: "Mock and quiz", description: "Take a timed JAMB mock or quiz on JAMB Prep and see where you rank." };

/** Where a quiz or mock link lands: /quiz/CODE. */
export default function Page() {
  // The code comes from the URL at request time, so the page streams in behind a Suspense boundary.
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <QuizPage />
    </Suspense>
  );
}
