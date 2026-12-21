import type { Metadata } from "next";
import { AskScreen } from "@/components/ask/ask-screen";

export const metadata: Metadata = {
  title: "Ask JAMB Prep: subject combinations and admission questions",
  description: "Check the UTME subjects and O'level requirements for your course, and ask your JAMB and admission questions.",
};

export default function AskPage() {
  return <AskScreen />;
}
