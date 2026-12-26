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

    const [{ monthly3 }] = await tx`select to_regprocedure('public.mock_month(text)') is not null as monthly3`;
    if (!monthly3) await tx.unsafe(readFileSync(new URL("../migrations/20261226000003_mock_month.sql", import.meta.url), "utf8"));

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
    // A second mock in a far month, so the month's average is only these two.
    await tx.unsafe("reset role");
    await tx`update public.quizzes set opens_at = '2030-05-04T05:00Z', closes_at = '2030-05-05T21:00Z' where code = 'ZZMOCK'`;
    const [{ id: second }] = await tx`insert into public.quizzes (code, kind, title, opens_at, closes_at, max_subjects, open_to_all)
      values ('ZZMOCK2', 'mock', 'Test mock 2', now() - interval '1 hour', now() + interval '1 hour', 2, true) returning id`;
    await tx`insert into public.quiz_questions (quiz_id, position, subject_id, question, correct_option)
      select ${second}, position, subject_id, question, correct_option from public.quiz_questions where quiz_id = ${id}`;
    await as(MEMBER);
    await tx`select public.quiz_start('ZZMOCK2', 'Tunde', ${["english", "physics"]})`;
    await tx`select public.quiz_save('ZZMOCK2', ${tx.json({ 1: "B", 2: "B", 3: "B", 4: "B" })}, true)`;
    await tx.unsafe("reset role");
    await tx`update public.quizzes set opens_at = '2030-05-18T05:00Z', closes_at = '2030-05-19T21:00Z' where code = 'ZZMOCK2'`;

    await as(MEMBER);
    const [{ m }] = await tx`select public.mock_month('2030-05') as m`;
    check("the month covers both mocks", m.mocks.length === 2 && m.takers === 2, m);
    check("score is the average of the mocks sat", m.me?.score === 125 && m.me?.mocks === 2, m.me);
    check("one mock is not averaged with a zero", m.rows[0]?.score === 200 && m.rows[0]?.mocks === 1, m.rows);
    check("points to pass the next student", m.me?.gap === 76, m.me);
    const [{ mine: history }] = await tx`select public.my_mocks() as mine`;
    check("my mocks, oldest first", history.map((h) => h.code).join() === "ZZMOCK,ZZMOCK2" && history[1].score === 200, history);

    await as(GUEST, true);
    const [{ t: ticket }] = await tx`select public.mock_ticket() as t`;
    check("a guest with a mock gets a ticket", Boolean(ticket));
    check("a guest cannot claim", (await tx`select public.mock_claim(${ticket}) as n`)[0].n === 0);
    await as(MEMBER);
    check("a mock the account has sat stays put", (await tx`select public.mock_claim(${ticket}) as n`)[0].n === 0);
    await tx.unsafe("reset role");
    await tx`delete from public.quiz_attempts where user_id = ${MEMBER}`;
    await as(GUEST, true);
    const [{ t: again }] = await tx`select public.mock_ticket() as t`;
    await as(MEMBER);
    check("the guest's mock moves to the account", (await tx`select public.mock_claim(${again}) as n`)[0].n === 1);
    check("a ticket works once", (await tx`select public.mock_claim(${again}) as n`)[0].n === 0);
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(e.message);
}
await sql.end();
console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  ${f}`);
process.exit(failures.length ? 1 : 0);
