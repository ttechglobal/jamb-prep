import type { Metadata } from "next";
import { Suspense } from "react";
import { PlanView } from "@/components/plan/plan-view";

export const metadata: Metadata = { title: "Study plan" };

export default function PlanPage() {
  return (
    <Suspense>
      <PlanView />
    </Suspense>
  );
}
