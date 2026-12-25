// Tests for the admin pages by exam year and time range. Runs against the real database inside one transaction that
// is always rolled back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:windows   (add --print to see the counts)
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const MIGRATION = new URL("../migrations/20261225000001_admin_windows.sql", import.meta.url);
const CALLS = ["admin_home_window", "admin_students_window", "admin_subjects_window", "admin_app_window"];

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed++;
  else failures.push(`${name}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
}
class Rollback extends Error {}

try {
  await sql.begin(async (tx) => {
    await tx.unsafe("set local lock_timeout = '3s'");
    const [{ applied }] = await tx`select to_regprocedure('public.admin_home_window(int,text)') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(MIGRATION, "utf8"));

    const as = async (role) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', '{}', true)`;
      await tx.unsafe(`set local role ${role}`);
    };
    for (const role of ["anon", "authenticated"]) {
      await as(role);
      for (const fn of CALLS) {
        let blocked = false;
        try {
          await tx.savepoint((s) => s.unsafe(`select public.${fn}(2027, '7d')`));
        } catch {
          blocked = true;
        }
        check(`${role} cannot call ${fn}`, blocked);
      }
    }

    await as("service_role");
    const get = async (fn, season, range) => (await tx.unsafe(`select public.${fn}($1::int, $2::text) as r`, [season, range]))[0].r;
    const home = {};
    for (const range of ["24h", "7d", "30d", "all"]) home[range] = await get("admin_home_window", null, range);
    const grows = (key) => home["24h"][key] <= home["7d"][key] && home["7d"][key] <= home["30d"][key] && home["30d"][key] <= home.all[key];
    for (const key of ["joined", "active", "revenue_kobo"]) check(`${key} never shrinks as the range grows`, grows(key), Object.values(home).map((h) => h[key]));
    check("the whole year has no period before", home.all.joined_before === null && home.all.active_before === null);
    check("7 days has a period before", home["7d"].joined_before !== null);
    check("no more active members than members", home.all.active <= home.all.members, [home.all.active, home.all.members]);
    check("returning students are among the active", Object.values(home).every((h) => h.returning <= h.active));
    check("five sign-up steps", home["7d"].funnel.length === 5);
    check("the chart has at least 14 days", home["24h"].unit === "day" && home["24h"].people.length >= 14, home["24h"].people.length);
    check("an unknown year falls back to one that exists", (await get("admin_home_window", 2099, "7d")).season === home["7d"].season);

    const students = await get("admin_students_window", 2027, "30d");
    check("students match the members on Overview", students.total === home.all.members, [students.total, home.all.members]);
    check("one activity row per member", students.activity.length === students.total);

    const subjects = await get("admin_subjects_window", 2027, "all");
    check("subjects keep reports and doubtful keys", Array.isArray(subjects.reports) && Array.isArray(subjects.suspect));
    check("no more answered right than answered", subjects.subjects.every((x) => x.correct <= x.marked));

    const app = await get("admin_app_window", 2027, "all");
    check("phone steps only narrow", app.steps.opened >= app.steps.signed_in && app.steps.signed_in >= app.steps.finished && app.steps.finished >= app.steps.returned, app.steps);
    check("app users are among those who practised", app.reach.on_app <= app.reach.practised, app.reach);
    check("versions add up to the phones", app.versions.reduce((n, v) => n + v.phones, 0) === app.totals.phones);

    if (process.argv.includes("--print")) {
      for (const [range, h] of Object.entries(home)) console.log(range, { members: h.members, joined: h.joined, active: h.active, returning: h.returning, revenue: h.revenue_kobo / 100 });
      console.log("app", app.totals, app.steps, app.reach);
    }
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(`${e.message}${e.position ? ` at ${e.position}` : ""}`);
} finally {
  await sql.end();
}

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  FAIL ${f}`);
process.exit(failures.length ? 1 : 0);
