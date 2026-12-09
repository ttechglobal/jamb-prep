// Tests for get_my_analytics and section tracking. Runs against the real database inside one transaction that is
// always rolled back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:analytics
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const MIGRATION = new URL("../migrations/20261209000001_progress_and_sections.sql", import.meta.url);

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
    const [{ applied }] = await tx`select to_regprocedure('public.get_my_analytics()') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(MIGRATION, "utf8"));

    // The student with the most answers this week, so every part of the result has something in it.
    const [top] = await tx`
      select user_id from public.practice_answers
      where answered_at > now() - interval '6 days' and is_correct is not null
      group by user_id order by count(*) desc limit 1`;

    const as = async (role, sub) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify(sub ? { sub, role } : {})}, true)`;
      await tx.unsafe(`set local role ${role}`);
    };

    await as("anon");
    let blocked = false;
    try {
      await tx.savepoint((s) => s`select public.get_my_analytics()`);
    } catch {
      blocked = true;
    }
    check("a signed-out visitor cannot read progress", blocked);
    await tx`select public.track_event('zz-test-visitor-1', 'section_view', ${tx.json({ section: "zz-test" })})`;
    await tx`select public.track_event('zz-test-visitor-1', 'section_view', ${tx.json({ section: "zz-test" })})`;

    if (top) {
      await as("authenticated", top.user_id);
      const [{ r }] = await tx`select public.get_my_analytics() as r`;
      check("all three ranges come back", ["7", "14", "30"].every((k) => r[k]), Object.keys(r));
      check("longer ranges never hold less", r["7"].answered <= r["14"].answered && r["14"].answered <= r["30"].answered);
      const total = r["30"].subjects.reduce((n, s) => n + s.answered, 0);
      check("subjects add up to the total", total === r["30"].answered, { total, all: r["30"].answered });
      check("topics need four answers", r["30"].topics.every((t) => t.answered >= 4 && t.correct <= t.answered));
      check("days fit the range", r["7"].days >= 1 && r["7"].days <= 7, r["7"].days);
    }

    await as("service_role");
    const [{ f }] = await tx`select public.admin_features(7) as f`;
    const row = f.sections.find((x) => x.section === "zz-test");
    check("a section counts people, not opens", row?.people === 1, row);
    check("the older numbers are still there", f.modes && f.study_plan && f.read, Object.keys(f));
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) throw e;
}

await sql.end();
console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  x ${f}`);
process.exit(failures.length ? 1 : 0);
