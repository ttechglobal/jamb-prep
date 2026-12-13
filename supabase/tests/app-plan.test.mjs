// Tests that a study plan set uploaded from the app earns plan stars, against the real database inside one
// transaction that is always rolled back; the migration is run inside it first if it is not applied yet.
// Run: npm run db:test:app-plan
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const STUDENT = "00000000-0000-4000-8000-0000000000f1";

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
    await tx.unsafe("set local statement_timeout = '20s'");
    await tx.unsafe("set local idle_in_transaction_session_timeout = '20s'");
    const [{ applied }] = await tx`select coalesce(pg_get_functiondef(to_regprocedure('public.app_upload_round(jsonb)')) like '%planKey%', false) as applied`;
    if (!applied) await tx.unsafe(read("../migrations/20261214000001_app_plan_rounds.sql"));

    await tx`insert into auth.users (id, aud, role, email, is_anonymous) values (${STUDENT}, 'authenticated', 'authenticated', 'app-plan@example.test', false)`;
    await tx`insert into public.profiles (id) values (${STUDENT}) on conflict do nothing`;
    for (const s of ["english", "biology", "mathematics", "physics"]) {
      await tx`insert into public.student_subjects (user_id, subject_id, target_score) values (${STUDENT}, ${s}, 70)`;
    }
    const as = async () => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: STUDENT, role: "authenticated", is_anonymous: false })}, true)`;
      await tx.unsafe("set local role authenticated");
    };
    await as();
    const built = (await tx`select public.plan_build() as r`)[0].r;
    const week = built.plan.weeks[built.currentWeek - 1];
    const [first, second] = week.topics;

    const questionsFor = async (topic, n) => {
      await tx.unsafe("reset role");
      return tx`
        select q.id, s.correct_option as answer from public.questions q
        join public.question_solutions s on s.question_id = q.id
        join public.topics t on t.id = q.topic_id
        where q.subject_id = ${topic.subjectId} and t.name = any (${topic.topicNames}) and q.status = 'published' and s.correct_option is not null
        limit ${n}`;
    };
    const upload = async (questions, extra) => {
      await as();
      const round = {
        id: randomUUID(), mode: "subject", feedback: "end", startedAt: new Date(Date.now() - 60000).toISOString(),
        submittedAt: new Date().toISOString(), timeSpentSec: 50,
        questions: questions.map((q) => ({ id: q.id, selected: q.answer, ms: 1000 })), ...extra,
      };
      return (await tx`select public.app_upload_round(${JSON.stringify(round)}::text::jsonb) as r`)[0].r;
    };
    const stars = async (key) => {
      await tx.unsafe("reset role");
      const [s] = await tx`select stars, best_percent from public.plan_stars where user_id = ${STUDENT} and key = ${key}`;
      return s;
    };

    const full = await questionsFor(first, 10);
    check("a one-question set is saved", (await upload(full.slice(0, 1), { planKey: first.key, planWeek: week.week })).status === "saved");
    check("but earns no plan stars", !(await stars(first.key)), await stars(first.key));

    const others = await questionsFor(second, 10);
    await upload(others, { planKey: first.key, planWeek: week.week });
    check("another topic's questions earn nothing", !(await stars(first.key)));

    await upload(full, { planKey: first.key, planWeek: 9 });
    check("a week it is not on earns nothing", !(await stars(first.key)));

    await upload(full, { planKey: first.key, planWeek: week.week });
    const s = await stars(first.key);
    check("a full set on the topic earns its stars", s?.stars === 3 && s?.best_percent === 100, s);

    await as();
    const after = (await tx`select public.plan_get() as r`)[0].r;
    const topic = after.plan.weeks[built.currentWeek - 1].topics.find((t) => t.key === first.key);
    check("and the plan shows them", topic?.stars === 3, topic);
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(`stopped: ${e.message}`);
}
await sql.end();

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
