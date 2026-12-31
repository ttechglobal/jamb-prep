import "server-only";
import { cookies } from "next/headers";
import { RANGE_COOKIE, readWindow, YEAR_COOKIE, type Range, type WindowParams } from "@/lib/admin/window";

/** The address decides, then what was picked on another page, then the page's own start. Today ignores the kept range. */
export async function pickWindow(params: WindowParams, fallback: Range, { keepRange = true } = {}) {
  const [{ year, range }, jar] = await Promise.all([params, cookies()]);
  return readWindow({ year: year ?? jar.get(YEAR_COOKIE)?.value, range: range ?? (keepRange ? jar.get(RANGE_COOKIE)?.value : undefined) }, fallback);
}
