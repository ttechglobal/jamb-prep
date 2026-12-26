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
    const [{ counted }] = await tx`select exists (select 1 from information_schema.columns where table_name = 'quiz_attempts' and column_name = 'left_count') as counted`;
    if (!counted) await tx.unsafe(readFileSync(new URL("../migrations/20261226000002_mock_course_flags_numbers.sql", import.meta.url), "utf8"));

    await tx`insert into auth.users (id, aud, role, email, is_anonymous, created_at) values
      (${GUEST}, 'authenticated', 'authenticated', 'mock-guest@example.test', true, now()),
      (${MEMBER}, 'authenticated', 'authenticated', 'mock-member@example.test', false, now() - interval '30 days')`;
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
      await tx`select public.quiz_leave('ZZMOCK', 0)`;
      await tx`select public.quiz_leave('ZZMOCK', 1)`;
      await tx`select public.quiz_leave('ZZMOCK', 5)`;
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
    await as(GUEST, true);
    const [{ n }] = await tx`select public.quiz_leave('ZZMOCK', 1) as n`;
    check("leaving is counted one at a time, and not after submitting", n === 2, n);

    await tx.unsafe("reset role");
    const [profile] = await tx`select desired_course from public.profiles where id = ${MEMBER}`;
    check("an empty course leaves the profile alone", !profile || profile.desired_course === null, profile);
    await as(MEMBER);
    await tx`select public.set_desired_course('  Law ')`;
    const [mine] = await tx`select desired_course from public.profiles where id = ${MEMBER}`;
    check("the profile keeps the course", !mine || mine.desired_course === "Law", mine);
    check("the member has a profile row", Boolean(mine));
    try {
      await tx.savepoint((sp) => sp`select public.admin_mock_numbers()`);
      check("a student cannot read the admin numbers", false, "was allowed");
    } catch (e) {
      check("a student cannot read the admin numbers", e.message.includes("permission denied"), e.message);
    }

    await tx.unsafe("reset role");
    await tx.unsafe("set local role service_role");
    const [{ numbers }] = await tx`select public.admin_mock_numbers() as numbers`;
    const mock = numbers.mocks.find((m) => m.code === "ZZMOCK");
    check("admin counts new and existing", mock?.started === 2 && mock?.newStarted === 1 && mock?.newFinished === 1, mock);
    check("a guest has no account yet", mock?.newAccounts === 0 && mock?.newCameBack === 0, mock);
    check("admin lists the leave count", mock?.entries?.[0]?.left === 2, mock?.entries);
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(e.message);
}
await sql.end();
console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  ${f}`);
process.exit(failures.length ? 1 : 0);
