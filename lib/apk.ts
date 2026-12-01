/**
 * The Android app (an APK file, installed by hand until it is on the Play Store).
 *
 * Nothing about it shows anywhere until the file is ready. To switch it on, put the file somewhere it can be
 * downloaded and set NEXT_PUBLIC_APK_URL to its address (for example "/jambprep.apk" for a file in /public, or a full
 * https address) and redeploy. Optionally set NEXT_PUBLIC_APK_SIZE (for example "42 MB") to show its size.
 * With no address set, the landing page, the in-app prompt and the Profile card all stay hidden.
 */
export const APK_URL = (process.env.NEXT_PUBLIC_APK_URL ?? "").trim();
export const APK_SIZE = (process.env.NEXT_PUBLIC_APK_SIZE ?? "").trim();
export const APK_READY = APK_URL.length > 0;

/** Remembers that this device has been given the file, so the in-app prompt stops asking. */
export const APK_DONE_KEY = "jp:apk:done";

export function apkDownloaded(): boolean {
  try {
    return localStorage.getItem(APK_DONE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markApkDownloaded() {
  try {
    localStorage.setItem(APK_DONE_KEY, "1");
  } catch {}
}
