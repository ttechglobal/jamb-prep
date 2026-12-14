import Link from "next/link";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { CopyLink, OrganisationForm } from "@/components/admin/organisation-forms";
import { RefreshButton } from "@/components/admin/refresh-button";
import { makeTestLink } from "@/app/admin/organisations/actions";
import { Button } from "@/components/ui/button";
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
          {!o.test_of && !result.data.some((t) => t.test_of === o.id) ? (
            <form action={makeTestLink} className="mt-3">
              <input type="hidden" name="id" value={o.id} />
              <Button type="submit" size="sm" variant="outline">
                Make a test link
              </Button>
            </form>
          ) : null}
        </AdminCard>
      ))}

      <AdminCard title="Add an organisation" sub="It gets its own page and link at once. Make a test link afterwards if they want to try it first.">
        <OrganisationForm />
      </AdminCard>
    </div>
  );
}
