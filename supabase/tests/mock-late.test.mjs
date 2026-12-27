// Tests for taking a monthly mock after it has closed. Runs against the real database inside one transaction that is
// always rolled back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:mock-late
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const EARLY = "00000000-0000-4000-8000-0000000000e1";
const LATE = "00000000-0000-4000-8000-0000000000e2";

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
    await tx.unsafe("set local statement_timeout = '20s'");
    await tx.unsafe("set local idle_in_transaction_session_timeout = '20s'");
    const [{ applied }] = await tx`select to_regproc('private.mock_until') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(new URL("../migrations/20261228000001_mock_late_entry.sql", import.meta.url), "utf8"));

    const [{ r: real }] = await tx`select public.quiz_info('MOCKDEC') as r`;
    console.log("December mock with the change:", { state: real.state, late: real.late, closesAt: real.closesAt, until: real.until });

    await tx`insert into auth.users (id, aud, role, email, is_anonymous, created_at) values
      (${EARLY}, 'authenticated', 'authenticated', 'early-guest@example.test', true, now()),
      (${LATE}, 'authenticated', 'authenticated', 'late-guest@example.test', true, now())`;
    const [{ id }] = await tx`insert into public.quizzes (code, kind, title, opens_at, closes_at, max_subjects, open_to_all, seconds_per_question)
      values ('ZZLATE', 'mock', 'Test mock', now() - interval '3 hours', now() + interval '1 hour', 1, true, 40) returning id`;
    const [{ opens_at: nextOpens }] = await tx`insert into public.quizzes (code, kind, title, opens_at, closes_at, max_subjects, open_to_all)
      values ('ZZNEXT', 'mock', 'Next test mock', now() + interval '1 day', now() + interval '2 days', 1, true) returning opens_at`;
    for (let position = 1; position <= 4; position++) {
      await tx`insert into public.quiz_questions (quiz_id, position, subject_id, question, correct_option)
        values (${id}, ${position}, 'english', ${tx.json({ id: `l${position}`, subjectId: "english", stem: [], options: [] })}, 'B')`;
    }

    const as = async (user) => {
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: user, role: "authenticated", is_anonymous: true })}, true)`;
      await tx.unsafe("set local role authenticated");
    };
    const call = async (user, query) => {
      await as(user);
      const [{ r }] = await query();
      await tx.unsafe("reset role");
      return r;
    };
    const info = (user) => call(user, () => tx`select public.quiz_info('ZZLATE') as r`);
    const start = (user, name) => call(user, () => tx`select public.quiz_start('ZZLATE', ${name}, ${["english"]}) as r`);
    const save = (user, answers, submit) => call(user, () => tx`select public.quiz_save('ZZLATE', ${tx.json(answers)}, ${submit}) as r`);
    const result = (user) => call(user, () => tx`select public.quiz_result('ZZLATE') as r`);

    // While the mock is open.
    let i = await info(EARLY);
    check("open, not late", i.state === "open" && i.late === false, i);
    await start(EARLY, "Early Ada");
    await save(EARLY, { 1: "B" }, true);

    // It closes an hour ago: the early paper was started before that.
    await tx`update public.quizzes set closes_at = now() - interval '1 hour' where id = ${id}`;
    await tx`update public.quiz_attempts set started_at = now() - interval '2 hours' where quiz_id = ${id}`;

    i = await info(LATE);
    check("after closing it is still open, and late", i.state === "open" && i.late === true, i);
    check("late entry lasts until the next mock opens", Date.parse(i.until) === nextOpens.getTime(), i.until);

    const paper = await start(LATE, "Late Bola");
    check("a late student gets the paper", paper.questions.length === 4, paper.questions.length);
    await tx`update public.quiz_attempts set seen_at = now() - interval '1 hour' where quiz_id = ${id} and user_id = ${LATE}`;
    await save(LATE, { 1: "B" }, false);
    let [a] = await tx`select used_sec from public.quiz_attempts where quiz_id = ${id} and user_id = ${LATE}`;
    check("a late paper can be left and continued", a.used_sec < 60, a.used_sec);
    await save(LATE, { 1: "B", 2: "B", 3: "B", 4: "B" }, true);

    const late = await result(LATE);
    check("a late paper is marked", late.score === 100 && late.locked === "account", late);
    check("a late entry is ranked with the rest", late.rank === 1 && late.finishers === 2, late);
    const early = await result(EARLY);
    check("a better late score moves an early place", early.rank === 2 && early.finishers === 2, early);

    const [{ r: board }] = await tx`select public.quiz_leaderboard('ZZLATE') as r`;
    check("the leaderboard has both", board.length === 2 && board[0].name.startsWith("Late"), board);
    const [{ r: month }] = await tx`select public.mock_month(to_char(now() - interval '3 hours', 'YYYY-MM')) as r`;
    check("the month's ranking counts late entries", month.rows.some((row) => row.name.startsWith("Late")), month.rows.length);
    const mine = await call(LATE, () => tx`select public.my_mocks() as r`);
    check("it is among the student's own mocks", mine.length === 1 && mine[0].score === 100, mine);

    const again = await start(LATE, "Late Bola");
    const [{ n }] = await tx`select count(*)::int as n from public.quiz_attempts where quiz_id = ${id} and user_id = ${LATE}`;
    check("still one attempt", n === 1 && again.answers["4"] === "B", n);

    // Once the next mock opens, nobody new can start.
    await tx`update public.quizzes set opens_at = now() - interval '1 minute' where code = 'ZZNEXT'`;
    await tx`delete from public.quiz_attempts where quiz_id = ${id} and user_id = ${LATE}`;
    i = await info(LATE);
    check("closed when the next mock opens", i.state === "closed" && i.late === false, i);
    let refused = null;
    await tx.savepoint((sp) => sp`select 1`);
    try {
      await tx.savepoint(async (sp) => {
        await sp`select set_config('request.jwt.claims', ${JSON.stringify({ sub: LATE, role: "authenticated", is_anonymous: true })}, true)`;
        await sp.unsafe("set local role authenticated");
        await sp`select public.quiz_start('ZZLATE', 'Late Bola', ${["english"]})`;
      });
    } catch (err) {
      refused = err.message;
    }
    check("a start is refused then", refused === "quiz_closed", refused);
    await tx.unsafe("reset role");

    throw new Rollback();
  });
} catch (err) {
  if (!(err instanceof Rollback)) failures.push(err.message);
}

await sql.end();
console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
