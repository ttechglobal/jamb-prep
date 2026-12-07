// Tests for community quizzes. Runs against the real database inside one transaction that is always
// rolled back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:quiz
// Nothing is kept, but run it at a quiet time: a first run creates the tables inside the transaction.
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const MIGRATION = new URL("../migrations/20261206000001_community_quiz.sql", import.meta.url);
const GUEST = "00000000-0000-4000-8000-0000000000b1";
const MEMBER = "00000000-0000-4000-8000-0000000000b2";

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
    const [{ applied }] = await tx`select to_regclass('public.quizzes') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(MIGRATION, "utf8"));

    await tx`insert into auth.users (id, aud, role, email, is_anonymous) values
      (${GUEST}, 'authenticated', 'authenticated', 'quiz-guest@example.test', true),
      (${MEMBER}, 'authenticated', 'authenticated', 'quiz-member@example.test', false)`;
    const [{ id }] = await tx`insert into public.quizzes (code, kind, title, week, opens_at, closes_at, max_subjects)
      values ('ZZTEST', 'weekly', 'Test', null, now() - interval '1 hour', now() + interval '1 hour', 2) returning id`;
    let position = 0;
    for (const subject of ["physics", "physics", "chemistry", "biology"]) {
      await tx`insert into public.quiz_questions (quiz_id, position, subject_id, question, correct_option)
        values (${id}, ${++position}, ${subject}, ${tx.json({ id: `t${position}`, subjectId: subject, stem: [], options: [] })}, 'B')`;
    }

    const as = async (user, anonymous = false) => {
      await tx.unsafe("reset role");
      const claims = user ? { sub: user, role: "authenticated", is_anonymous: anonymous } : {};
      await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`;
      await tx.unsafe(`set local role ${user ? "authenticated" : "anon"}`);
    };
    const refused = async (name, run, expected) => {
      try {
        await tx.savepoint(run);
        check(name, false, "was allowed");
      } catch (e) {
        check(name, e.message.includes(expected), e.message);
      }
    };

    await as(null);
    const [{ info }] = await tx`select public.quiz_info(' zztest ') as info`;
    check("a visitor can look up a code in any case", info.state === "open" && info.subjects.length === 3 && info.mine === null, info);
    await refused("a visitor cannot start", (s) => s`select public.quiz_start('ZZTEST', 'Ada', array['physics'])`, "permission denied");
    await refused("the tables are closed", (s) => s`select * from public.quiz_questions`, "permission denied");

    await as(GUEST, true);
    await refused("too many subjects", (s) => s`select public.quiz_start('ZZTEST', 'Ada', array['physics','chemistry','biology'])`, "invalid_subjects");
    await refused("a subject the quiz lacks", (s) => s`select public.quiz_start('ZZTEST', 'Ada', array['government'])`, "invalid_subjects");
    const [{ a }] = await tx`select public.quiz_start('ZZTEST', 'ada obi', array['physics','chemistry']) as a`;
    check("only the chosen subjects are served", a.questions.length === 3, a.questions.length);
    check("no answers are sent", !/correct|solution/i.test(JSON.stringify(a)), a);
    const [{ again }] = await tx`select public.quiz_start('ZZTEST', 'x', array['biology']) as again`;
    check("starting again returns the same attempt", again.questions.length === 3, again.questions.length);
    const [{ early }] = await tx`select public.quiz_result('ZZTEST') as early`;
    check("no result while running", early === null, early);

    await tx`select public.quiz_save('ZZTEST', ${tx.json({ 1: "B", 2: "A" })}, false)`;
    await tx`select public.quiz_save('ZZTEST', ${tx.json({ 1: "B", 2: "A", 3: "B", 4: "B", 9: "Z" })}, true)`;
    await tx`select public.quiz_save('ZZTEST', ${tx.json({ 1: "B", 2: "B", 3: "B" })}, true)`;
    const [{ r }] = await tx`select public.quiz_result('ZZTEST') as r`;
    check("scored once, on the chosen subjects only", r.correct === 2 && r.total === 3, r);
    check("a guest sees the score but not the answers", r.locked === "account" && r.review === null, r);

    await tx.unsafe("reset role");
    await tx`update auth.users set is_anonymous = false where id = ${GUEST}`;
    await as(GUEST);
    const [{ open }] = await tx`select public.quiz_result('ZZTEST') as open`;
    check("with an account, answers wait for closing", open.locked === "until_close" && open.review === null, open);
    await tx.unsafe("reset role");
    await tx`update public.quizzes set opens_at = now() - interval '2 hours', closes_at = now() - interval '1 second' where id = ${id}`;
    await as(GUEST);
    const [{ closed }] = await tx`select public.quiz_result('ZZTEST') as closed`;
    check("answers open after closing", closed.locked === null && closed.review.length === 3, closed);

    await as(MEMBER);
    await refused("no new attempts after closing", (s) => s`select public.quiz_start('ZZTEST', 'Bola', array['physics'])`, "quiz_closed");
    await refused("an unknown code", (s) => s`select public.quiz_info('NOPE99')`, "quiz_not_found");

    await as(null);
    const [{ board }] = await tx`select public.quiz_leaderboard('ZZTEST') as board`;
    check("the leaderboard shortens names", board.length === 1 && board[0].name === "Ada O." && board[0].me === false, board);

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
