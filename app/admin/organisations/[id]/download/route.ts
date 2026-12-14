import { adminDb, isAdmin } from "@/lib/admin/auth";
import { progressSheet, type SponsoredStudent } from "@/lib/organisations/admin";

/** The progress sheet to send an organisation. Read afresh, so it is as of now. */
export async function GET(_: Request, { params }: RouteContext<"/admin/organisations/[id]/download">) {
  if (!(await isAdmin())) return new Response("Sign in to the admin first.", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const { data, error } = await adminDb().rpc("admin_organisation_students", { p_id: id });
  if (error) return new Response("Couldn't load the students. Try again.", { status: 500 });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  return new Response(progressSheet(data as SponsoredStudent[]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="progress-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
