import { Suspense } from "react";
import { LoginForm } from "@/components/admin/forms";
import { isAdmin } from "@/lib/admin/auth";

/** Every admin page goes through this. Pages decide what to render only after the password check passes. */
export function AdminPage({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Loading />}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) return <LoginForm />;
  return children;
}

function Loading() {
  return (
    <div role="status" className="animate-pulse space-y-5 motion-reduce:animate-none">
      <span className="sr-only">Loading…</span>
      <div className="h-9 w-48 rounded-xl bg-muted" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((n) => (
          <div key={n} className="game-card h-24" />
        ))}
      </div>
      <div className="game-card h-72" />
    </div>
  );
}
