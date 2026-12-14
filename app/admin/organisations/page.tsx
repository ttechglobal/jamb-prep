import Link from "next/link";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { CopyLink, OrganisationForm } from "@/components/admin/organisation-forms";
import { RefreshButton } from "@/components/admin/refresh-button";
import { adminRpc } from "@/lib/admin/data";
import type { Organisation } from "@/lib/organisations/admin";

export default function AdminOrganisationsPage() {
  return (
    <AdminPage>
      <Data />
    </AdminPage>
  );
}

async function Data() {
  const result = await adminRpc<Organisation[]>("admin_organisations");
  if (!result) {
    return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the organisations. Press Refresh to try again. If this is new, the database change may not be applied yet.</p>
        <RefreshButton />
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Organisations</h1>
          <p className="text-muted-foreground">Sponsors, their links and places this season.</p>
        </div>
        <RefreshButton at={result.at} />
      </div>

      {result.data.map((o) => (
        <AdminCard key={o.id} title={o.name} sub={`${o.used} of ${o.places} places used. ${o.joined} joined.${o.active ? "" : " Link closed."}`}>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <CopyLink code={o.code} />
            <Link href={`/admin/organisations/${o.id}`} className="font-semibold text-primary hover:underline">
              See students
            </Link>
          </div>
          <OrganisationForm organisation={o} />
        </AdminCard>
      ))}

      <AdminCard title="Add an organisation" sub="It gets its own link. Students who join through it take the places in turn.">
        <OrganisationForm />
      </AdminCard>
    </div>
  );
}
