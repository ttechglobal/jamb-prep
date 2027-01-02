// Tests rounds uploaded from the phone and desktop app against the real database inside one transaction that is
// always rolled back; the migration is run inside that transaction first if it is not applied yet.
// Run: npm run db:test:app-rounds
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const STUDENT = "00000000-0000-4000-8000-0000000000e1";
const OTHER = "00000000-0000-4000-8000-0000000000e2";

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
    const [{ applied }] = await tx`select to_regprocedure('public.app_upload_round(jsonb)') is not null as applied`;
    if (!applied) await tx.unsafe(read("../migrations/20261213000001_app_rounds.sql"));

    // Rounds played offline on the web are recorded apart from the phone app's (20270101000006).
    const [{ def }] = await tx`select pg_get_functiondef('public.app_upload_round(jsonb)'::regprocedure) as def`;
    if (!def.includes("web_offline")) await tx.unsafe(read("../migrations/20270101000006_web_offline_rounds.sql"));

    const [{ reading }] = await tx`select to_regprocedure('public.web_novel_bank()') is not null as reading`;
    if (!reading) await tx.unsafe(read("../migrations/20270101000007_web_offline_reading.sql"));

    for (const [id, name] of [[STUDENT, "one"], [OTHER, "two"]]) {
      await tx`insert into auth.users (id, aud, role, email, is_anonymous) values (${id}, 'authenticated', 'authenticated', ${`app-${name}@example.test`}, false)`;
      await tx`insert into public.profiles (id) values (${id}) on conflict do nothing`;
    }
    const questions = await tx`
      select q.id, s.correct_option as answer from public.questions q join public.question_solutions s on s.question_id = q.id
      where q.subject_id = 'physics' and q.status = 'published' and s.correct_option is not null limit 5`;
    const wrong = (a) => (a === "A" ? "B" : "A");

    const as = async (user, anonymous = false) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: user, role: "authenticated", is_anonymous: anonymous })}, true)`;
      await tx.unsafe("set local role authenticated");
    };
    const upload = async (round) => (await tx`select public.app_upload_round(${JSON.stringify(round)}::text::jsonb) as r`)[0].r;
    const progress = async (user) => {
      await tx.unsafe("reset role");
      const [p] = await tx`select xp, current_streak, sessions_completed, questions_answered, last_practice_day::text as day from public.player_progress where user_id = ${user}`;
      return p;
    };
    const ago = (days, secs = 0) => new Date(Date.now() - days * 86400000 - secs * 1000).toISOString();
    // Four right and one wrong, ten seconds each.
    const round = (days, extra = {}) => ({
      id: randomUUID(), mode: "subject", feedback: "instant", startedAt: ago(days, 60), submittedAt: ago(days), timeSpentSec: 50,
      questions: questions.map((q, i) => ({ id: q.id, selected: i === 4 ? wrong(q.answer) : q.answer, ms: 10000 })),
      ...extra,
    });

    await as(STUDENT);
    const yesterday = round(1);
    check("a round is saved", (await upload(yesterday)).status === "saved");
    check("sending it again changes nothing", (await upload(yesterday)).status === "duplicate");
    let p = await progress(STUDENT);
    check("XP is the same as on the web", p.xp === 4 * 2 + 2, p);
    check("it counts once", p.sessions_completed === 1 && p.questions_answered === 5, p);
    check("the streak starts on the day it was played", p.current_streak === 1, p);
    const [s] = await tx`select correct_count, accuracy, duration_sec, submitted_at::date::text as day from public.practice_sessions where id = ${yesterday.id}`;
    check("the server marks it", s.correct_count === 4 && s.accuracy === 80 && s.duration_sec === 50, s);
    const [x] = await tx`select count(*)::int as n from public.xp_log where user_id = ${STUDENT} and at < now() - interval '20 hours'`;
    check("the leaderboard dates the XP to when it was played", x.n === 1, x);

    await as(STUDENT);
    await upload(round(0));
    p = await progress(STUDENT);
    check("the next day carries the streak on", p.current_streak === 2, p);
    const lastDay = p.day;

    await as(STUDENT);
    await upload(round(3));
    p = await progress(STUDENT);
    check("an old round counts but does not move the streak back", p.current_streak === 2 && p.day === lastDay && p.sessions_completed === 3, p);

    await as(STUDENT);
    check("a very old round is left out", (await upload(round(90))).reason === "too_old");
    check("a future date is not believed", (await upload(round(-5))).status === "saved");
    await tx.unsafe("reset role");
    const [f] = await tx`select count(*)::int as n from public.practice_sessions where user_id = ${STUDENT} and submitted_at > now() + interval '1 minute'`;
    check("no round ends in the future", f.n === 0, f);

    await as(STUDENT);
    const web = round(0, { source: "web" });
    check("a web offline round is saved", (await upload(web)).status === "saved");
    await tx.unsafe("reset role");
    const sources = await tx`select id, config ->> 'source' as source from public.practice_sessions where id in (${web.id}, ${yesterday.id})`;
    const of = (id) => sources.find((r) => r.id === id)?.source;
    check("a web round is recorded as web_offline", of(web.id) === "web_offline", sources);
    check("an app round is still recorded as app", of(yesterday.id) === "app", sources);

    await as(STUDENT);
    const shorts = round(0, { source: "web", mode: "quick_five", shorts: true });
    check("an offline Shorts set is saved", (await upload(shorts)).status === "saved");
    const novel = (await tx`select public.web_novel_bank() as r`)[0].r;
    check("a free student gets some novel questions", novel.length > 0 && novel.length <= 20 && novel.every((q) => q.free && q.novel && q.correct_option && q.solution), novel.length);
    await tx.unsafe("reset role");
    const marked = await tx`select id, config ? 'shorts' as shorts from public.practice_sessions where id in (${shorts.id}, ${web.id})`;
    check("it is recorded as Shorts", marked.find((r) => r.id === shorts.id)?.shorts === true, marked);
    check("an ordinary round is not", marked.find((r) => r.id === web.id)?.shorts === false, marked);
    await tx`update public.profiles set premium_until = now() + interval '1 day' where id = ${STUDENT}`;
    await as(STUDENT);
    const all = (await tx`select public.web_novel_bank() as r`)[0].r;
    check("Premium gets every novel question", all.length > novel.length, [all.length, novel.length]);
    await as(OTHER, true);
    try {
      await tx.savepoint(async () => tx`select public.web_novel_bank()`);
      check("guests get no novel questions", false, "was allowed");
    } catch (e) {
      check("guests get no novel questions", e.message.includes("account_required"), e.message);
    }

    await as(OTHER);
    check("another student cannot take a round", (await upload(yesterday)).reason === "not_yours");
    check("unknown questions are refused", (await upload(round(0, { questions: [{ id: randomUUID(), selected: "A", ms: 1 }] }))).reason === "no_questions");

    await as(OTHER, true);
    try {
      await tx.savepoint(async () => upload(round(0)));
      check("guests cannot upload", false, "was allowed");
    } catch (e) {
      check("guests cannot upload", e.message.includes("account_required"), e.message);
    }
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(`stopped: ${e.message}`);
}
await sql.end();

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
