import { supabase } from "@/lib/supabase/client";

/**
 * Sponsored students (../jambprep-design/organisations/SPEC.md). The code from an organisation's link waits
 * here while the visitor signs up or signs in, so they come back to the join page.
 */
const KEY = "jp:org";

export const cleanOrgCode = (raw: unknown) => {
  const code = String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === 6 ? code : null;
};

export function savedOrg(): string | null {
  try {
    return cleanOrgCode(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function saveOrg(code: string) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    // Private mode: the student can open the link again after signing up.
  }
}

export function clearOrg() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

export const orgPath = (code: string) => `/o/${code}`;

export interface Membership {
  code: string;
  name: string;
  status: "placed" | "waiting" | "removed";
  until: string | null;
}

/** What an organisation's page shows, all of it filled in from the admin. */
export interface OrganisationPage {
  name: string;
  about: string | null;
  logo: string | null;
  /** A link for the organisation to try. It has its own places and its own student list. */
  test: boolean;
  /** Whether any sponsored places are left. Never how many. When none are, the page does not say Premium is paid for. */
  places_free: boolean;
}

/** The organisation behind a link, or null when the code is wrong or closed. Throws when it can't be checked. */
export async function organisationPage(code: string): Promise<OrganisationPage | null> {
  const { data, error } = await supabase().rpc("organisation_page", { p_code: code });
  if (error) throw new Error("Couldn't check the link.");
  return (data as OrganisationPage | null) ?? null;
}

export async function myOrganisation(): Promise<Membership | null> {
  const { data, error } = await supabase().rpc("my_organisation");
  if (error) throw new Error("Couldn't check your account.");
  return (data as Membership | null) ?? null;
}

const WHY: Record<string, string> = {
  account_required: "Create an account first, then join.",
  invalid_code: "That link is no longer open.",
  other_organisation: "You have already joined another organisation this season.",
  consent_required: "Tick the box to continue.",
  name_required: "Enter your full name.",
};

export async function joinOrganisation(code: string, fullName: string, consent: boolean): Promise<Membership> {
  const { data, error } = await supabase().rpc("join_organisation", { p_code: code, p_full_name: fullName, p_consent: consent });
  if (error) throw new Error(WHY[error.message] ?? "Couldn't join. Check your connection and try again.");
  return data as Membership;
}
