// Tests for leaving and continuing a monthly mock. Runs against the real database inside one transaction that is
// always rolled back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:mock-resume. It takes a lock on quiz_attempts until it rolls back: not while a mock is busy.
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const GUEST = "00000000-0000-4000-8000-0000000000d1";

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
    const [{ applied }] = await tx`select exists (select 1 from information_schema.columns where table_name = 'quiz_attempts' and column_name = 'used_sec') as applied`;
    if (!applied) await tx.unsafe(readFileSync(new URL("../migrations/20261226000004_mock_resume.sql", import.meta.url), "utf8"));

    await tx`insert into auth.users (id, aud, role, email, is_anonymous, created_at) values
      (${GUEST}, 'authenticated', 'authenticated', 'resume-guest@example.test', true, now())`;
    const [{ id }] = await tx`insert into public.quizzes (code, kind, title, opens_at, closes_at, max_subjects, open_to_all, seconds_per_question)
      values ('ZZRESUME', 'mock', 'Test mock', now() - interval '5 hours', now() + interval '3 hours', 2, true, 40) returning id`;
    let position = 0;
    for (const subject of [...Array(45).fill("english"), ...Array(45).fill("physics")]) {
      await tx`insert into public.quiz_questions (quiz_id, position, subject_id, question, correct_option)
        values (${id}, ${++position}, ${subject}, ${tx.json({ id: `r${position}`, subjectId: subject, stem: [], options: [] })}, 'B')`;
    }
    // Ninety questions of 40 seconds: an hour.

    const asGuest = async () => {
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: GUEST, role: "authenticated", is_anonymous: true })}, true)`;
      await tx.unsafe("set local role authenticated");
    };
    const row = async () => {
      await tx.unsafe("reset role");
      const [a] = await tx`select a.used_sec, a.submitted_at, a.duration_sec, a.answers,
        round(extract(epoch from a.deadline_at - z.closes_at))::int as past_close, round(extract(epoch from a.deadline_at - now()))::int as to_deadline
        from public.quiz_attempts a join public.quizzes z on z.id = a.quiz_id where a.quiz_id = ${id} and a.user_id = ${GUEST}`;
      return a;
    };
    /** As if the paper was last heard from this long ago. */
    const silence = async (seconds) => {
      await tx.unsafe("reset role");
      await tx`update public.quiz_attempts set seen_at = now() - make_interval(secs => ${seconds}) where quiz_id = ${id}`;
    };
    const start = async () => {
      await asGuest();
      return (await tx`select public.quiz_start('ZZRESUME', 'Ada Obi', ${["english", "physics"]}) as p`)[0].p;
    };
    const save = async (answers, submit = false) => {
      await asGuest();
      return (await tx`select public.quiz_save('ZZRESUME', ${tx.json(answers)}, ${submit}) as s`)[0].s;
    };
    const left = (p) => Math.round((Date.parse(p.deadlineAt) - Date.parse(p.serverNow)) / 1000);

    const first = await start();
    check("a new paper has its full time", left(first) === 3600, left(first));
    let a = await row();
    check("an unfinished paper waits for the mock to close", a.past_close === 0 && a.used_sec === 0, a);

    await silence(60);
    await save({ 1: "B" });
    a = await row();
    check("time with the paper open is counted", a.used_sec === 60, a.used_sec);

    await silence(2000);
    const back = await start();
    a = await row();
    check("time away is not counted", a.used_sec === 60, a.used_sec);
    check("the page is told what is left", left(back) === 3540, left(back));
    check("the answers are still there", back.answers["1"] === "B", back.answers);

    await tx`update public.quiz_attempts set used_sec = 3590 where quiz_id = ${id}`;
    await silence(30);
    await save({ 1: "B", 2: "B" });
    a = await row();
    check("the clock ends the paper when the time is used", a.to_deadline <= 0, a);
    const done = await save({ 1: "B", 2: "B" }, true);
    a = await row();
    check("it is submitted", done.submitted === true, done);
    check("it is timed by the time used", a.duration_sec === 3620, a.duration_sec);

    // After the mock closes the clock no longer stops.
    await tx`delete from public.quiz_attempts where quiz_id = ${id}`;
    await start();
    await tx.unsafe("reset role");
    await tx`update public.quizzes set closes_at = now() - interval '1 minute' where id = ${id}`;
    await tx`update public.quiz_attempts set deadline_at = now() + interval '10 minutes', used_sec = 3000 where quiz_id = ${id}`;
    await silence(300);
    await save({ 1: "B" });
    a = await row();
    check("after closing, time away counts", a.used_sec === 3300, a.used_sec);

    await tx.unsafe("reset role");
    await tx`update public.quiz_attempts set deadline_at = now() - interval '5 minutes' where quiz_id = ${id}`;
    await start();
    a = await row();
    check("an expired paper is not revived", a.used_sec === 3300 && a.to_deadline < 0, a);

    throw new Rollback();
  });
} catch (err) {
  if (!(err instanceof Rollback)) failures.push(err.message);
}

await sql.end();
console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
