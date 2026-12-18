import { AmbassadorResetForm } from "@/components/ambassador/forms";

export default async function AmbassadorResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <div className="mx-auto mt-6 max-w-sm">
      <AmbassadorResetForm token={token} />
    </div>
  );
}
