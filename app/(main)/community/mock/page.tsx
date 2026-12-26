import type { Metadata } from "next";
import { MockHub } from "@/components/quiz/mock-hub";

export const metadata: Metadata = { title: "Monthly mock" };

export default function Page() {
  return (
    <div className="mx-auto max-w-xl lg:max-w-5xl">
      <MockHub />
    </div>
  );
}
