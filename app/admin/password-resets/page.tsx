import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { PageHead } from "@/components/admin/page-head";
import { ResetRequests, type ResetRequest } from "@/components/admin/reset-requests";
import { adminDb } from "@/lib/admin/auth";
import { accountLabel } from "@/lib/auth/phone";

export default function PasswordResetsPage() {
  return (
    <AdminPage>
      <Requests />
    </AdminPage>
  );
}

async function Requests() {
  const { data, error } = await adminDb()
    .from("password_reset_requests")
    .select("id, login, contact, created_at")
    .eq("status", "open")
    .order("created_at", { ascending: true });

  const head = <PageHead title="Students" question="Who is locked out?" section="students" path="/admin/password-resets" />;
  if (error) {
    return (
      <div className="space-y-5">
        {head}
        <p role="alert">Couldn&apos;t load the requests. The database change may not be applied yet (npm run db:push).</p>
      </div>
    );
  }

  const when = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });
  const requests: ResetRequest[] = (data ?? []).map((r) => ({
    id: r.id,
    who: accountLabel(r.login),
    contact: `0${r.contact.slice(3)}`,
    whatsapp: r.contact,
    at: when.format(new Date(r.created_at)),
  }));

  return (
    <div className="space-y-5">
      {head}
      <AdminCard
        title={`Waiting for help (${requests.length})`}
        sub="Students who forgot their password and can't use email. Check it is really them, then create a link and send it on WhatsApp."
      >
        <ResetRequests requests={requests} />
      </AdminCard>
    </div>
  );
}
