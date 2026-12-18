import { Suspense } from "react";
import { AmbassadorResetForm } from "@/components/ambassador/forms";

export default function AmbassadorResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return (
    <Suspense fallback={<p className="py-10 text-center text-muted-foreground">Loading…</p>}>
      <ResetForm searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetForm({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <div className="mx-auto mt-6 max-w-sm">
      <AmbassadorResetForm token={token} />
    </div>
  );
}
