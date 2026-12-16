// The novel in mocks and English rounds. Runs against the real database inside one transaction that is always
// rolled back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:novel-rounds   (at a quiet time)
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const PREMIUM = "00000000-0000-4000-8000-0000000000c1";
const FREE = "00000000-0000-4000-8000-0000000000c2";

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
    await tx.unsafe("set local statement_timeout = '30s'");
    await tx.unsafe("set local idle_in_transaction_session_timeout = '30s'");
    const [{ applied }] = await tx`select to_regprocedure('private.novel_topic()') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(new URL("../migrations/20261216000003_novel_in_rounds.sql", import.meta.url), "utf8"));

    const [counts] = await tx`
      select (select count(*)::int from public.novel_questions) as bank,
        (select count(*)::int from public.questions where topic_id = private.novel_topic() and status = 'published') as copied`;
    check("every novel question is in the bank", counts.bank === counts.copied, counts);

    await tx`insert into auth.users (id, aud, role, email, is_anonymous) values
      (${PREMIUM}, 'authenticated', 'authenticated', 'novel-premium@example.test', false),
      (${FREE}, 'authenticated', 'authenticated', 'novel-free@example.test', false)`;
    await tx`insert into public.profiles (id) values (${PREMIUM}), (${FREE}) on conflict do nothing`;
    await tx`update public.profiles set premium_until = now() + interval '1 day' where id = ${PREMIUM}`;
    for (const user of [PREMIUM, FREE]) {
      for (const subject of ["english", "physics", "chemistry", "biology"]) {
        await tx`insert into public.student_subjects (user_id, subject_id) values (${user}, ${subject})`;
      }
    }

    const as = async (user) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: user, role: "authenticated" })}, true)`;
      await tx.unsafe("set local role authenticated");
    };
    // How many English questions a round drew, and how many of them are from the novel.
    const round = async (user, config) => {
      await as(user);
      const [{ s }] = await tx`select public.start_session(${tx.json(config)}) as s`;
      await tx.unsafe("reset role");
      const [n] = await tx`
        select count(*)::int as english, (count(*) filter (where q.topic_id = private.novel_topic()))::int as novel
        from public.practice_session_questions sq join public.questions q on q.id = sq.question_id
        where sq.session_id = ${s.id} and sq.subject_id = 'english'`;
      return n;
    };

    for (const [who, user] of [["premium", PREMIUM], ["free", FREE]]) {
      const mock = await round(user, { mode: "mock" });
      check(`${who} mock has 60 English with 10 from the novel`, mock.english === 60 && mock.novel === 10, mock);
      const five = await round(user, { mode: "quick_five", subjectIds: ["english"] });
      check(`${who} Quick Five has 1 from the novel`, five.english === 5 && five.novel === 1, five);
      for (const count of [10, 20]) {
        const r = await round(user, { mode: "subject", subjectIds: ["english"], count });
        check(`${who} round of ${count} has 2 from the novel`, r.english === count && r.novel === 2, r);
      }
    }
    const [{ topic }] = await tx`select id as topic from public.topics where subject_id = 'english' and name = 'Lexis and Structure'`;
    const chosen = await round(PREMIUM, { mode: "subject", subjectIds: ["english"], topicId: topic, count: 10 });
    check("a chosen topic has none of the novel", chosen.novel === 0 && chosen.english === 10, chosen);

    await as(FREE);
    const [{ pack }] = await tx`select public.sync_questions('english') as pack`;
    await tx.unsafe("reset role");
    const [{ leaked }] = await tx`select count(*)::int as leaked from public.questions where topic_id = private.novel_topic()
      and id in (select (x ->> 'id')::uuid from jsonb_array_elements(${tx.json(pack.questions)}) x)`;
    check("phone downloads leave the novel out for now", leaked === 0 && pack.questions.length > 0, leaked);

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
