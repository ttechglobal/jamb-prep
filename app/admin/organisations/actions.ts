"use server";

import { revalidatePath, updateTag } from "next/cache";
import type { FormState } from "@/app/admin/actions";
import { adminDb, isAdmin } from "@/lib/admin/auth";
import { ADMIN_TAG } from "@/lib/admin/data";

const UUID = /^[0-9a-f-]{36}$/;

function changed() {
  updateTag(ADMIN_TAG);
  revalidatePath("/admin/organisations", "layout");
}

/** Adds an organisation, or changes one's name, places or whether its link is open. */
export async function saveOrganisation(_: FormState, form: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "Sign in again." };
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const places = Number(form.get("places"));
  if (name.length < 2 || name.length > 80) return { error: "The name needs 2 to 80 characters." };
  if (!Number.isInteger(places) || places < 0 || places > 100_000) return { error: "Enter the number of places." };
  if (id && !UUID.test(id)) return { error: "Unknown organisation." };
  const { error } = await adminDb().rpc("admin_organisation_save", {
    p_id: id || null,
    p_name: name,
    p_places: places,
    // A new one has no tick box and opens straight away.
    p_active: id ? form.get("active") === "on" : true,
  });
  if (error) return { error: "Couldn't save. Try again." };
  changed();
  return { ok: id ? "Saved." : "Added. Copy its link below." };
}

export async function removeStudent(form: FormData) {
  if (!(await isAdmin())) return;
  const id = String(form.get("id") ?? "");
  const user = String(form.get("user") ?? "");
  if (!UUID.test(id) || !UUID.test(user)) return;
  const { error } = await adminDb().rpc("admin_organisation_remove", { p_id: id, p_user: user });
  if (error) throw new Error("Couldn't remove the student. Try again.");
  changed();
}
