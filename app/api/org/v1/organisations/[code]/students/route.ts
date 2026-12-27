import { createHmac, timingSafeEqual } from "node:crypto";
import { adminDb } from "@/lib/admin/auth";
import type { Organisation, SponsoredStudent } from "@/lib/organisations/admin";

/**
 * Read-only, for the Exam Prep dashboard alone. It sends one organisation's students and how they practise,
 * never a phone number or email. Both servers hold ORG_API_SECRET; without it here, the route is off.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/org/v1/organisations/[code]/students">) {
  const secret = process.env.ORG_API_SECRET ?? "";
  if (secret.length < 32) return Response.json({ error: "not_configured" }, { status: 503 });
  const given = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return Response.json({ error: "unauthorized" }, { status: 401 });

  const code = (await params).code.toUpperCase();
  const db = adminDb();
  const all = await db.rpc("admin_organisations");
  if (all.error) return Response.json({ error: "failed" }, { status: 500 });
  const org = (all.data as Organisation[]).find((o) => o.code === code);
  if (!org) return Response.json({ error: "not_found" }, { status: 404 });
  const students = await db.rpc("admin_organisation_students", { p_id: org.id });
  if (students.error) return Response.json({ error: "failed" }, { status: 500 });

  return Response.json(
    {
      organisation: { code: org.code, name: org.name, places: org.places, used: org.used, joined: org.joined, open: org.active },
      students: (students.data as SponsoredStudent[]).map(({ account, ...student }) => ({
        ...student,
        // The same person on two exam apps gives the same key, without the phone number or email leaving.
        key: account ? createHmac("sha256", secret).update(account.trim().toLowerCase()).digest("hex").slice(0, 24) : null,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
