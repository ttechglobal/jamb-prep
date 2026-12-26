// Tests for the monthly mock board. Runs against the real database inside one transaction that is always rolled
// back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:mock-board. It takes a lock on quiz_attempts until it rolls back: not while a mock is busy.
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const GUEST = "00000000-0000-4000-8000-0000000000c1";
const MEMBER = "00000000-0000-4000-8000-0000000000c2";

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed++;
  else failures.push(`${name}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
}
class Rollback extends Error {}

try {
  await sql.begin(async (tx) => {
    await tx.unsafe("set local lock_timeout = '2s'");
    await tx.unsafe("set local statement_timeout = '10s'");
    await tx.unsafe("set local idle_in_transaction_session_timeout = '10s'");
    const [{ applied }] = await tx`select exists (select 1 from information_schema.columns where table_name = 'quiz_attempts' and column_name = 'course') as applied`;
    if (!applied) await tx.unsafe(readFileSync(new URL("../migrations/20261226000001_mock_board.sql", import.meta.url), "utf8"));

    await tx`insert into auth.users (id, aud, role, email, is_anonymous) values
      (${GUEST}, 'authenticated', 'authenticated', 'mock-guest@example.test', true),
      (${MEMBER}, 'authenticated', 'authenticated', 'mock-member@example.test', false)`;
    const [{ id }] = await tx`insert into public.quizzes (code, kind, title, opens_at, closes_at, max_subjects, open_to_all)
      values ('ZZMOCK', 'mock', 'Test mock', now() - interval '1 hour', now() + interval '1 hour', 2, true) returning id`;
    let position = 0;
    for (const subject of ["english", "english", "physics", "physics"]) {
      await tx`insert into public.quiz_questions (quiz_id, position, subject_id, question, correct_option)
        values (${id}, ${++position}, ${subject}, ${tx.json({ id: `m${position}`, subjectId: subject, stem: [], options: [] })}, 'B')`;
    }

    const as = async (user, anonymous = false) => {
      await tx.unsafe("reset role");
      const claims = user ? { sub: user, role: "authenticated", is_anonymous: anonymous } : {};
      await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`;
      await tx.unsafe(`set local role ${user ? "authenticated" : "anon"}`);
    };
    const board = async () => (await tx`select public.quiz_leaderboard('ZZMOCK') as b`)[0].b;
    const sit = async (name, course, answers) => {
      await tx`select public.quiz_start('ZZMOCK', ${name}, ${["english", "physics"]})`;
      await tx`select public.quiz_set_course('ZZMOCK', ${course})`;
      await tx`select public.quiz_save('ZZMOCK', ${tx.json(answers)}, true)`;
    };

    await as(GUEST, true);
    await sit("Ada Obi", "  Medicine   and Surgery ", { 1: "B", 2: "B", 3: "B", 4: "B" });
    await tx`select public.quiz_set_course('ZZMOCK', 'Changed later')`;
    await as(MEMBER);
    await sit("Tunde", "", { 1: "B", 2: "A", 3: "A", 4: "A" });

    await as(null);
    const rows = await board();
    check("both are on the board", rows.length === 2, rows);
    check("ranked by score", rows[0]?.score === 200 && rows[1]?.score === 50, rows);
    check("name is shortened", rows[0]?.name === "Ada O.", rows[0]);
    check("course is tidied and kept after submitting", rows[0]?.course === "Medicine and Surgery", rows[0]);
    check("an empty course is left out", rows[1]?.course === null, rows[1]);
    check("a visitor is not marked as anyone", rows.every((r) => r.me === false), rows);
    try {
      await tx.savepoint((sp) => sp`select public.quiz_set_course('ZZMOCK', 'x')`);
      check("a visitor cannot set a course", false, "was allowed");
    } catch (e) {
      check("a visitor cannot set a course", e.message.includes("permission denied"), e.message);
    }
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(e.message);
}
await sql.end();
console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  ${f}`);
process.exit(failures.length ? 1 : 0);
