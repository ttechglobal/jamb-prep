import { headers } from "next/headers";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { siteUrl } from "@/lib/email/resend";
import { samples } from "@/lib/email/templates";

export default function EmailsPage() {
  return (
    <AdminPage>
      <Previews />
    </AdminPage>
  );
}

/** Every email as a student sees it, with made-up details. Nothing is sent from here. */
async function Previews() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const site = siteUrl(`${h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https")}://${host}`);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Emails</h1>
      <p className="text-sm text-muted-foreground">What each email looks like. The details are made up, and nothing is sent from this page.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {samples(site).map(({ name, email }) => (
          <AdminCard key={name} title={name} sub={`Subject: ${email.subject}`}>
            <iframe title={name} srcDoc={email.html} sandbox="" className="mt-3 h-[34rem] w-full rounded-xl border bg-white" />
          </AdminCard>
        ))}
      </div>
    </div>
  );
}
