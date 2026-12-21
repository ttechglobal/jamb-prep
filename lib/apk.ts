/**
 * The Android app (an APK file, installed by hand until it is on the Play Store).
 *
 * The file is public/jambprep.apk. For a new release, copy the signed APK over it and update the size below.
 * NEXT_PUBLIC_APK_URL and NEXT_PUBLIC_APK_SIZE override both, for a file hosted somewhere else.
 */
export const APK_URL = (process.env.NEXT_PUBLIC_APK_URL ?? "/jambprep.apk").trim();
export const APK_SIZE = (process.env.NEXT_PUBLIC_APK_SIZE ?? "29 MB").trim();
/**
 * Screenshot of the virus-scan result for the app file, shown on the install page. Put the image in public/install/
 * and set this to its path, for example "/install/scan.png". While it is empty, nothing is shown.
 */
export const APK_SCAN_IMAGE = (process.env.NEXT_PUBLIC_APK_SCAN ?? "").trim();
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
