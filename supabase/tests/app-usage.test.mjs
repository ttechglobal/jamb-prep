// Tests for mobile app usage (app_sync, school screen views, admin_app_usage).
// Runs against the real database inside one transaction that is always rolled back; if the migration has not
// been applied yet it is run inside that transaction first, so nothing is left behind either way.
// Run: npm run db:test:usage
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const MIGRATION = new URL("../migrations/20261201000004_mobile_app_usage.sql", import.meta.url);

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed++;
  else failures.push(`${name}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
}
class Rollback extends Error {}

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const PHONE = uuid(501);
const SCHOOL_PC = uuid(502);

try {
  await sql.begin(async (tx) => {
    // Never wait on a live table: give up instead of holding students up.
    await tx.unsafe("set local lock_timeout = '3s'");
    const [{ applied }] = await tx`select to_regclass('public.app_events') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(MIGRATION, "utf8"));

    const as = async (role) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', '{}', true)`;
      await tx.unsafe(`set local role ${role}`);
    };
    const sync = async (events, platform = "android") =>
      (await tx`select public.app_sync(${PHONE}::uuid, ${JSON.stringify(events)}::text::jsonb, '1.2.0', ${platform}) as r`)[0].r;
    const usage = async () => {
      await as("service_role");
      return (await tx`select public.admin_app_usage(7) as r`)[0].r;
    };
    const rejects = async (name, expected, fn) => {
      try {
        await tx.savepoint(fn);
        check(name, false, "was allowed");
      } catch (e) {
        check(name, e.message.includes(expected), e.message);
      }
    };

    const before = await usage();
    const now = new Date().toISOString();
    const event = (n, kind, props = {}, extra = {}) => ({ id: uuid(600 + n), at: now, kind, props, ...extra });

    await as("anon");
    const batch = [
      event(1, "app_opened"),
      event(2, "screen_view", { screen: "zz_test_home" }),
      event(3, "screen_view", { screen: "zz_test_home" }),
      event(4, "session_started", { total: 5 }, { subject: "english", mode: "quick_five" }),
      event(5, "session_completed", { total: 5, answered: 4, correct: 3 }, { subject: "english", mode: "quick_five" }),
      event(6, "subscribe_tapped"),
      event(7, "not_a_kind"),
      { ...event(8, "app_opened"), at: "yesterday-ish" },
      { ...event(9, "app_opened"), at: "2026-13-45T99:00:00Z" },
      { ...event(10, "app_opened"), id: "nope" },
    ];
    const first = await sync(batch);
    check("good events are accepted, bad rows dropped without failing the batch", first.accepted === 6, first);
    check("a retried batch adds nothing", (await sync(batch)).accepted === 0);
    await rejects("more than 100 events is refused", "bad_batch", (s) =>
      s`select public.app_sync(${PHONE}::uuid, ${JSON.stringify(Array.from({ length: 101 }, () => ({})))}::text::jsonb, '1', 'android')`);
    await rejects("an unknown platform is refused", "bad_batch", (s) => s`select public.app_sync(${PHONE}::uuid, '[]'::jsonb, '1', 'toaster')`);
    await rejects("the app cannot read the events table", "permission denied", (s) => s`select count(*) from public.app_events`);
    await rejects("the app cannot read the admin numbers", "permission denied", (s) => s`select public.admin_app_usage(7)`);

    const after = await usage();
    const diff = (k) => after.totals[k] - before.totals[k];
    check("one more phone, active today", diff("installs") === 1 && diff("active_today") === 1 && after.new_installs - before.new_installs === 1, after.totals);
    check("rounds and questions are counted", diff("rounds_started") === 1 && diff("rounds_finished") === 1 && diff("questions") === 4, after.totals);
    check("subscribe taps count phones", diff("subscribe_taps") === 1, after.totals);
    const screen = after.screens.find((s) => s.screen === "zz_test_home");
    check("screens show phones and views", screen?.phones === 1 && screen.views === 2, screen);
    check("versions are listed", after.versions.some((v) => v.version === "1.2.0" && v.platform === "android"), after.versions);

    await as("anon");
    await tx`select public.register_school_device(${SCHOOL_PC}::uuid, 'Usage Test School', '08099990000', 'Lagos', 'Ikeja', 'UTS', 1, '1.0.0', 'windows', false)`;
    const school = [{ id: uuid(700), at: now, kind: "screen_view", props: { screen: "zz_test_downloads" } }];
    const [{ r }] = await tx`select public.school_sync(${SCHOOL_PC}::uuid, ${JSON.stringify(school)}::text::jsonb, '1.0.0') as r`;
    check("a school may now send screen views", r.accepted === 1, r);
    check("and they show in the admin numbers", (await usage()).school_screens.some((s) => s.screen === "zz_test_downloads"));

    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(e.message);
} finally {
  await sql.end();
}

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(" -", f);
process.exit(failures.length ? 1 : 0);
