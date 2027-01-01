import type { Metadata } from "next";
import { SharedView } from "@/components/shorts/shared-view";

export const metadata: Metadata = {
  title: "Can you get this one?",
  description: "A JAMB question a friend sent you. Answer it free on JAMB Prep.",
  robots: { index: false },
};

export default function SharedQuestionPage() {
  return (
    <main className="h-dvh overflow-hidden bg-[#0B141A]">
      <SharedView />
    </main>
  );
}
