import Link from "next/link";
import { notFound } from "next/navigation";
import { removeStudent } from "@/app/admin/organisations/actions";
import { AdminCard } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { RefreshButton } from "@/components/admin/refresh-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { adminCached, adminRpc } from "@/lib/admin/data";
import { accountLabel } from "@/lib/auth/phone";
import { accuracy, day, type Organisation, type SponsoredStudent } from "@/lib/organisations/admin";
import { cn } from "@/lib/utils";

export default function AdminOrganisationPage({ params }: PageProps<"/admin/organisations/[id]">) {
  return (
    <AdminPage>
      <Data params={params} />
    </AdminPage>
  );
}

async function Data({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [all, students] = await Promise.all([
    adminRpc<Organisation[]>("admin_organisations"),
    adminCached<SponsoredStudent[]>(`organisation:${id}`, (db) => db.rpc("admin_organisation_students", { p_id: id })),
  ]);
  const org = all?.data.find((o) => o.id === id);
  if (all && !org) notFound();
  if (!org || !students) {
    return (
      <div className="space-y-3">
        <p role="alert">Couldn&apos;t load the students. Press Refresh to try again.</p>
        <RefreshButton />
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <Link href="/admin/organisations" className="text-sm font-semibold text-primary hover:underline">
        All organisations
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-3xl font-semibold">{org.name}</h1>
          <p className="text-muted-foreground">
            {org.used} of {org.places} places used. {org.joined} joined.
          </p>
        </div>
        <RefreshButton at={students.at} />
        {/* A plain link: this is a file to download, not a page. */}
        <a href={`/admin/organisations/${id}/download`} className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
          Download sheet
        </a>
      </div>

      <AdminCard title="Students" sub="In the order they joined. The downloaded sheet leaves out phone numbers and emails.">
        {students.data.length ? (
          <table className="mt-2 w-full min-w-[56rem] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                {["Student", "Place", "Joined", "Last active", "Streak", "Sessions", "Questions", "Accuracy", "Best mock", ""].map((h) => (
                  <th key={h} className="px-3 py-2 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {students.data.map((s) => (
                <tr key={s.id}>
                  <td className="px-3 py-2">
                    <span className="block font-semibold">{s.name}</span>
                    <span className="text-muted-foreground">{s.account ? accountLabel(s.account) : ""}</span>
                  </td>
                  <td className="px-3 py-2">{s.placed ? "Sponsored" : "Free"}</td>
                  <td className="px-3 py-2">{day(s.joined)}</td>
                  <td className="px-3 py-2">{day(s.last_active) || "Not yet"}</td>
                  <td className="px-3 py-2 tabular-nums">{s.streak}</td>
                  <td className="px-3 py-2 tabular-nums">{s.sessions}</td>
                  <td className="px-3 py-2 tabular-nums">{s.questions}</td>
                  <td className="px-3 py-2 tabular-nums">{accuracy(s.subjects) === null ? "–" : `${accuracy(s.subjects)}%`}</td>
                  <td className="px-3 py-2 tabular-nums">{s.best_mock ?? "–"}</td>
                  <td className="px-3 py-2">
                    <details>
                      <summary className="cursor-pointer font-semibold text-destructive">Remove</summary>
                      <form action={removeStudent} className="mt-2">
                        <input type="hidden" name="id" value={id} />
                        <input type="hidden" name="user" value={s.id} />
                        <Button type="submit" size="sm" variant="outline">
                          Yes, remove
                        </Button>
                      </form>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Nobody has joined yet. Send the organisation its link.</p>
        )}
      </AdminCard>
    </div>
  );
}
