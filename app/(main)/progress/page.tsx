import { MonthlyMockCard } from "@/components/practice/monthly-mock-card";
import { ProgressHome } from "@/components/progress/progress-home";

export default function ProgressPage() {
  return (
    <>
      <div className="mx-auto mb-3 max-w-xl">
        <MonthlyMockCard />
      </div>
      <ProgressHome />
    </>
  );
}
