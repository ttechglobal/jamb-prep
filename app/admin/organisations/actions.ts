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

/** A small picture as a data address, the only kind the database takes. */
const LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** Adds an organisation, or changes its page, places or whether its link is open. */
export async function saveOrganisation(_: FormState, form: FormData): Promise<FormState> {
  if (!(await isAdmin())) return { error: "Sign in again." };
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const places = Number(form.get("places"));
  if (name.length < 2 || name.length > 80) return { error: "The name needs 2 to 80 characters." };
  if (!Number.isInteger(places) || places < 0 || places > 100_000) return { error: "Enter the number of places." };
  if (id && !UUID.test(id)) return { error: "Unknown organisation." };
  // A test link's form has no description or logo fields, and nothing chosen keeps the logo that is there.
  const about = form.has("about") ? String(form.get("about")).trim() : null;
  if (about && about.length > 300) return { error: "Keep the description to 300 characters." };
  const chosen = String(form.get("logo") ?? "");
  if (chosen && (!LOGO.test(chosen) || chosen.length > 200_000)) return { error: "That picture can't be used. Try a PNG or JPG." };
  const logo = form.get("remove_logo") === "on" ? "" : chosen || null;
  const { error } = await adminDb().rpc("admin_organisation_save", {
    p_id: id || null,
    p_name: name,
    p_places: places,
    // A new one has no tick box and opens straight away.
    p_active: id ? form.get("active") === "on" : true,
    p_about: about,
    p_logo: logo,
  });
  if (error) return { error: "Couldn't save. Try again." };
  changed();
  return { ok: id ? "Saved." : "Added. Copy its link below." };
}

export async function makeTestLink(form: FormData) {
  if (!(await isAdmin())) return;
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return;
  const { error } = await adminDb().rpc("admin_organisation_test_link", { p_id: id });
  if (error) throw new Error("Couldn't make the test link. Try again.");
  changed();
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
