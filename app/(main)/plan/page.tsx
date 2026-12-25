import type { Metadata } from "next";
import { Suspense } from "react";
import { PlanView } from "@/components/plan/plan-view";
import { StudyTabs } from "@/components/study/study-tabs";

export const metadata: Metadata = { title: "Study plan" };

export default function PlanPage() {
  return (
    <>
      <StudyTabs active="plan" className="mx-auto" />
      <Suspense>
        <PlanView />
      </Suspense>
    </>
  );
}
