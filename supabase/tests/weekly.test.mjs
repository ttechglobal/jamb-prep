// Test for get_my_weekly. Runs inside a transaction that is always rolled back; applies the migration inside it if needed.
// Run: npm run db:test:weekly
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
let passed = 0;
const failures = [];
const check = (name, ok, detail) => (ok ? passed++ : failures.push(`${name}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`));
class Rollback extends Error {}

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`select to_regprocedure('public.get_my_weekly(text)') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(new URL("../migrations/20261211000003_weekly_accuracy.sql", import.meta.url), "utf8"));
    // Borrow a student with at least three answers on one subject, then move those answers in time inside the transaction.
    const [pick] = await tx`
      select a.user_id as id, q.subject_id::text as subject
      from public.practice_answers a join public.questions q on q.id = a.question_id
      group by a.user_id, q.subject_id having count(*) >= 3 limit 1`;
    if (!pick) throw new Error("need a student with three answers");
    const u = pick;
    const qs = { subject_id: pick.subject };
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: u.id, role: "authenticated" })}, true)`;
    await tx.unsafe("set local role authenticated");
    const none = (await tx`select public.get_my_weekly(${String(qs.subject_id)}) as w`)[0].w;
    check("six weeks returned", Array.isArray(none) && none.length === 6, none);
    await tx.unsafe("reset role");
    await tx.unsafe("reset role");
    await tx`delete from public.practice_answers x using public.questions q
      where x.user_id = ${u.id} and q.id = x.question_id and q.subject_id::text = ${pick.subject}
        and (x.session_id, x.question_id) not in (
          select a.session_id, a.question_id from public.practice_answers a join public.questions q2 on q2.id = a.question_id
          where a.user_id = ${u.id} and q2.subject_id::text = ${pick.subject} order by a.answered_at limit 3)`;
    const rows = await tx`select session_id, question_id from public.practice_answers x where user_id = ${u.id}
      and exists (select 1 from public.questions q where q.id = x.question_id and q.subject_id::text = ${pick.subject}) order by answered_at`;
    const plan = [[true, "0 days"], [false, "0 days"], [true, "9 days"]];
    for (let i = 0; i < 3; i++) {
      await tx`update public.practice_answers set is_correct = ${plan[i][0]}, answered_at = now() - ${plan[i][1]}::interval
        where session_id = ${rows[i].session_id} and question_id = ${rows[i].question_id}`;
    }
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: u.id, role: "authenticated" })}, true)`;
    await tx.unsafe("set local role authenticated");
    const w = (await tx`select public.get_my_weekly(${pick.subject}) as w`)[0].w;
    check("this week counted", w[5].answered === 2 && w[5].correct === 1, w);
    check("last week counted", w[4].answered === 1 && w[4].correct === 1, w);
    await tx.unsafe("reset role");
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(String(e.message ?? e));
}
await sql.end();
if (failures.length) {
  console.error(`${failures.length} failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`${passed} checks passed`);
