// Tests for Read tracking and admin_features. Runs against the real database inside one transaction that is always
// rolled back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:features
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const MIGRATION = new URL("../migrations/20261204000001_path_and_read_usage.sql", import.meta.url);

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
    const [{ applied }] = await tx`select to_regprocedure('public.admin_features(int)') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(MIGRATION, "utf8"));

    const as = async (role) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', '{}', true)`;
      await tx.unsafe(`set local role ${role}`);
    };
    const features = async () => {
      await as("service_role");
      return (await tx`select public.admin_features(7) as r`)[0].r;
    };

    const before = await features();
    await as("anon");
    for (const name of ["read_view", "lesson_open", "lesson_open", "landing_view", "not_an_event"]) {
      await tx`select public.track_event('zz-test-visitor-1', ${name}, '{}'::jsonb)`;
    }
    try {
      await tx.savepoint((s) => s`select public.admin_features(7)`);
      check("the app cannot read the admin numbers", false, "was allowed");
    } catch (e) {
      check("the app cannot read the admin numbers", e.message.includes("permission denied"), e.message);
    }
    const after = await features();
    const diff = (k) => after.read[k] - before.read[k];
    check("opening Read is counted once per visitor", diff("opened_read") === 1, after.read);
    check("lesson opens count people and opens", diff("opened_lesson") === 1 && diff("lessons_opened") === 2, after.read);

    await tx.unsafe("reset role");
    const [{ n }] = await tx`select count(*)::int n from public.events where visitor_id = 'zz-test-visitor-1'`;
    check("older events still count and unknown names are dropped", n === 4, n);

    const [{ path, subject }] = await tx`
      select count(*) filter (where config ? 'unitIds')::int path, count(*) filter (where mode = 'subject' and not config ? 'unitIds')::int subject
      from public.practice_sessions where started_at >= ((now() at time zone 'Africa/Lagos')::date - 6)::timestamp at time zone 'Africa/Lagos'`;
    const started = (m) => after.modes.find((x) => x.mode === m)?.started ?? 0;
    check("path rounds are listed apart from Subject Practice", started("path") === path && started("subject") === subject, after.modes);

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
