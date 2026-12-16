import "server-only";
import { adminDb } from "@/lib/admin/auth";

/**
 * The private test build of the phone app: the one APK in a private storage bucket, put there by
 * scripts/app-test.mjs, so a new build or taking it down needs no deploy.
 */
const BUCKET = "app-test";
/** Long enough to read the page and start the download on a slow phone. */
const LINK_SECONDS = 60 * 60;

export async function testBuild(): Promise<{ url: string; version: string; mb: number } | null> {
  const storage = adminDb().storage.from(BUCKET);
  const { data } = await storage.list();
  const apk = data?.find((f) => f.name.endsWith(".apk"));
  if (!apk) return null;
  const signed = await storage.createSignedUrl(apk.name, LINK_SECONDS, { download: apk.name });
  if (!signed.data) return null;
  return {
    url: signed.data.signedUrl,
    version: apk.name.match(/\d+\.\d+\.\d+/)?.[0] ?? "test",
    mb: Math.round((apk.metadata?.size ?? 0) / 1048576),
  };
}
