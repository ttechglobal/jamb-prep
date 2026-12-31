import { headers } from "next/headers";
import { EmailPreviews } from "@/components/admin/email-previews";
import { AdminPage } from "@/components/admin/gate";
import { PageHead } from "@/components/admin/page-head";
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
    <div className="space-y-5">
      <PageHead title="Messages" question="What does each email look like?" section="messages" path="/admin/emails" />
      <p className="text-sm text-muted-foreground">The details are made up. Nothing goes to students from here.</p>
      <EmailPreviews previews={samples(site).map(({ name, email }) => ({ name, subject: email.subject, html: email.html }))} />
    </div>
  );
}
