import { adminDb } from "@/lib/admin/auth";

/** Everyone who has ever been Premium, with when it ends. Empty (not an error) if the column isn't there yet. */
export async function premiumEnds(): Promise<Map<string, string>> {
  const { data } = await adminDb().from("profiles").select("id, premium_until").not("premium_until", "is", null);
  return new Map((data ?? []).map((r: { id: string; premium_until: string }) => [r.id, r.premium_until]));
}

/** Total naira received so far, and how many students have paid at least once. */
export async function revenue(): Promise<{ kobo: number; payers: number }> {
  const { data } = await adminDb().from("payments").select("user_id, amount_kobo");
  const rows = (data ?? []) as { user_id: string; amount_kobo: number }[];
  return { kobo: rows.reduce((n, r) => n + r.amount_kobo, 0), payers: new Set(rows.map((r) => r.user_id)).size };
}

export const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
