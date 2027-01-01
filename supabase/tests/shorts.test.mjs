// Tests for Shorts. Runs against the real database inside one transaction that is always rolled back; if the migration
// has not been applied yet it is run inside that transaction first. Run: npm run db:test:shorts. Until the migration is
// applied, writes to accounts and questions wait while it runs (a few seconds), so not at a busy time.
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const uid = (n) => `00000000-0000-4000-8000-0000000000${n}`;
const [ME, OTHER] = [uid("e1"), uid("e2")];
const SUBJECTS = ["english", "physics", "chemistry", "biology"];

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
    const [{ applied }] = await tx`select to_regclass('public.shorts_skips') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(new URL("../migrations/20270101000002_shorts.sql", import.meta.url), "utf8"));

    const [{ args }] = await tx`select pronargs::int as args from pg_proc where proname = 'shorts_next' and pronamespace = 'public'::regnamespace`;
    if (args === 0) await tx.unsafe(readFileSync(new URL("../migrations/20270101000003_shorts_subject.sql", import.meta.url), "utf8"));

    const [{ insights }] = await tx`select prosrc like '%funnel%' as insights from pg_proc where proname = 'admin_shorts' and pronamespace = 'public'::regnamespace`;
    if (!insights) await tx.unsafe(readFileSync(new URL("../migrations/20270101000004_shorts_insights.sql", import.meta.url), "utf8"));

    const [{ games }] = await tx`select prosrc like '%gamePlayed%' as games from pg_proc where proname = 'admin_shorts' and pronamespace = 'public'::regnamespace`;
    if (!games) await tx.unsafe(readFileSync(new URL("../migrations/20270101000005_shorts_game.sql", import.meta.url), "utf8"));

    const owner = () => tx.unsafe("reset role");
    const as = async (user) => {
      await owner();
      await tx`select set_config('request.jwt.claims', ${JSON.stringify(user ? { sub: user, role: "authenticated" } : {})}, true)`;
      await tx.unsafe(`set local role ${user ? "authenticated" : "anon"}`);
    };
    const rpc = async (name, ...args) => (await tx.unsafe(`select public.${name}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as r`, args))[0].r;
    const rejects = async (name, expected, fn) => {
      try {
        await tx.savepoint(fn);
        check(name, false, "was allowed");
      } catch (e) {
        check(name, e.message.includes(expected), e.message);
      }
    };
    const right = async (id) => (await tx`select correct_option from public.question_solutions where question_id = ${id}`)[0].correct_option;
    const row = async (id) => (await tx`select status, question_count, answered_count, correct_count from public.practice_sessions where id = ${id}`)[0];

    for (const [id, email] of [[ME, "shorts-me@example.test"], [OTHER, "shorts-other@example.test"]]) {
      await tx`insert into auth.users (id, aud, role, email, is_anonymous, email_confirmed_at) values (${id}, 'authenticated', 'authenticated', ${email}, false, now())`;
      for (const s of SUBJECTS) await tx`insert into public.student_subjects (user_id, subject_id) values (${id}, ${s})`;
    }
    // A free student.
    await tx`update public.profiles set premium_until = null where id in ${tx([ME, OTHER])}`;

    await as(ME);
    const first = await rpc("shorts_next");
    check("a set has 5 questions", first.questions.length === 5, first.questions.length);
    check("no answers are sent with it", !JSON.stringify(first.questions).includes("correctOption"));
    const [q1, q2, q3] = first.questions.map((x) => x.question.id);

    await owner();
    const key1 = await right(q1);
    await as(ME);
    await rpc("save_answer", first.sessionId, q1, key1);
    const skipped = await rpc("shorts_skip", first.sessionId, q2);
    check("skipping shows the answer", !!skipped.correctOption, skipped);
    await rejects("a skipped question cannot then be answered", "", (t) => t`select public.save_answer(${first.sessionId}, ${q2}, ${skipped.correctOption})`);
    check("it can be saved", (await rpc("toggle_saved_question", q2)) === true);
    const saved = await rpc("saved_question_list");
    check("a skipped saved question comes with its answer", saved.length === 1 && !!saved[0].reveal, saved);
    await rpc("toggle_saved_question", q3);
    check("an unanswered saved question comes without it", (await rpc("saved_question_list")).some((s) => s.question.id === q3 && !s.reveal));
    check("saving again removes it", (await rpc("toggle_saved_question", q3)) === false);

    const second = await rpc("shorts_next");
    check("the next set is another subject", second.subjectId !== first.subjectId, [first.subjectId, second.subjectId]);
    await owner();
    const done = await row(first.sessionId);
    check("the left set is scored on what was answered", done.status === "submitted" && done.question_count === 1 && done.correct_count === 1, done);
    await as(ME);
    await rpc("shorts_close", second.sessionId);
    const asked = await rpc("shorts_next", first.subjectId);
    check("a subject can be asked for", asked.subjectId === first.subjectId, [asked.subjectId, first.subjectId]);
    await rejects("only one of your own subjects", "onboarding_required", (t) => t`select public.shorts_next('government')`);
    await rpc("shorts_close", asked.sessionId);
    await owner();
    check("a set nobody answered is removed", (await row(second.sessionId)) === undefined);

    const [{ xp }] = await tx`select xp from public.player_progress where user_id = ${ME}`;
    check("answering earns XP", xp > 0, xp);

    await as(OTHER);
    await rejects("someone else cannot skip in your set", "session_closed", (t) => t`select public.shorts_skip(${second.sessionId}, ${q1})`);
    await rejects("cannot save a question never shown", "question_not_in_session", (t) => t`select public.toggle_saved_question(${q1})`);
    await rejects("cannot share a question never shown", "question_not_in_session", (t) => t`select public.share_question(${q1})`);

    await as(ME);
    const code = await rpc("share_question", q1);
    check("sharing again gives the same link", (await rpc("share_question", q1)) === code, code);
    await as(null);
    const open = await rpc("shared_question", code);
    check("a link opens without an account, with no answer", open.id === q1 && !JSON.stringify(open).includes("correctOption"), open);
    check("then gives the answer", (await rpc("shared_answer", code)).correctOption === key1);
    await rejects("signed out cannot start a set", "permission denied", (t) => t`select public.shorts_next()`);

    await owner();
    const [{ r: admin }] = await tx`select public.admin_shorts(null, '7d') as r`;
    check("the admin numbers read", admin.shares >= 1 && "compared" in admin && "learning" in admin, admin);
    check("the game counts read", Number.isInteger(admin.gameShown) && Number.isInteger(admin.gamePlayed), admin);
    check("the steps only get smaller", ["used", "opened", "one", "five", "ten", "twenty"].every((k, i, all) => !i || admin.funnel[all[i - 1]] >= admin.funnel[k]), admin.funnel);
    const ended = Object.values(admin.ends).reduce((a, b) => a + b, 0);
    check("every visit ends somewhere", ended === admin.visits, [admin.ends, admin.visits]);
    const [{ r: home }] = await tx`select public.admin_home_window(null, 'today') as r`;
    check("usage still reads", !!home.features, Object.keys(home));

    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(String(e));
}
await sql.end();
console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) console.log(failures.join("\n"));
process.exit(failures.length ? 1 : 0);
