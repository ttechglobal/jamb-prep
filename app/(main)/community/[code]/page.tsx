import type { Metadata } from "next";
import { Suspense } from "react";
import { QuizPage } from "@/components/quiz/quiz-page";

export const metadata: Metadata = { title: "Community quiz" };

export default function Page() {
  // The code comes from the URL at request time, so the page streams in behind a Suspense boundary.
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <QuizPage inApp />
    </Suspense>
  );
}
