// Tests the free question set and the study plan against the real database inside one transaction that is always
// rolled back; migrations not applied yet are run inside that transaction first.
// Run: npm run db:test:plan
// Nothing is kept, but run it at a quiet time: a first run changes functions inside the transaction.
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const FREE = "00000000-0000-4000-8000-0000000000d1";
const PAID = "00000000-0000-4000-8000-0000000000d2";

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
    // The run locks practice rounds against writes until it rolls back, so nothing may drag.
    await tx.unsafe("set local statement_timeout = '20s'");
    await tx.unsafe("set local idle_in_transaction_session_timeout = '20s'");
    const [{ applied }] = await tx`select to_regclass('public.study_plans') is not null as applied`;
    if (!applied) {
      await tx.unsafe(read("../migrations/20261207000003_free_set.sql"));
      await tx.unsafe(read("../migrations/20261207000004_study_plan.sql"));
    }
    const [{ sittings }] = await tx`select exists (select 1 from information_schema.columns where table_name = 'quiz_attempts' and column_name = 'sitting') as sittings`;
    if (!sittings) await tx.unsafe(read("../migrations/20261207000005_quiz_sittings_plan_sets.sql"));
    // The season is moved so that today is in week 1, whatever day the test runs.
    const moveTo = async (week) => {
      await tx.unsafe("reset role");
      await tx`update public.plan_weeks set from_date = private.lagos_today() - ((${week}::int - 1) * 7) + ((week - 1) * 7)`;
    };
    await moveTo(1);

    for (const [id, name] of [[FREE, "free"], [PAID, "paid"]]) {
      await tx`insert into auth.users (id, aud, role, email, is_anonymous) values (${id}, 'authenticated', 'authenticated', ${`plan-${name}@example.test`}, false)`;
      await tx`insert into public.profiles (id) values (${id}) on conflict do nothing`;
      await tx`insert into public.student_subjects (user_id, subject_id, target_score)
               select ${id}, s, 70 from unnest(array['english','physics','chemistry','biology']) s`;
    }
    await tx`update public.profiles set premium_until = now() + interval '1 year' where id = ${PAID}`;

    const as = async (user) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: user, role: "authenticated", is_anonymous: false })}, true)`;
      await tx.unsafe("set local role authenticated");
    };
    const rpc = async (name, args = []) => {
      const isJson = (a) => typeof a === "object" && a !== null;
      const list = args.map((a, i) => (isJson(a) ? `$${i + 1}::text::jsonb` : `$${i + 1}`)).join(", ");
      const [row] = await tx.unsafe(`select public.${name}(${list}) as r`, args.map((a) => (isJson(a) ? JSON.stringify(a) : a)));
      return row.r;
    };
    const refused = async (name, expected, run) => {
      try {
        await tx.savepoint(run);
        check(name, false, "was allowed");
      } catch (e) {
        check(name, e.message.includes(expected), e.message);
      }
    };
    const startAs = (s, config) => s`select public.start_session(${s.json(config)})`;
    let tick = 0;
    // Answers a session's questions, the first `right` correctly, then submits it.
    const finish = async (user, session, right) => {
      const ids = session.questions.map((q) => q.question.id);
      await tx.unsafe("reset role");
      const keys = new Map((await tx`select question_id, correct_option from public.question_solutions where question_id = any(${ids})`).map((r) => [r.question_id, r.correct_option]));
      await as(user);
      for (let i = 0; i < ids.length; i++) {
        const correct = keys.get(ids[i]);
        await rpc("save_answer", [session.id, ids[i], i < right ? correct : correct === "A" ? "B" : "A"]);
      }
      await tx.unsafe("reset role");
      await tx`update public.practice_answers set answered_at = now() + make_interval(secs => ${++tick}) where session_id = ${session.id}`;
      await as(user);
      return rpc("submit_session", [session.id]);
    };

    // The free set ------------------------------------------------------------
    await tx.unsafe("reset role");
    const sets = await tx`select f.subject_id, count(*)::int n, count(distinct q.content_hash)::int d
                          from private.free_questions f join public.questions q on q.id = f.question_id group by 1`;
    check("every set holds at most 100, with no repeats", sets.length >= 11 && sets.every((s) => s.n <= 100 && s.n === s.d), sets);
    const thin = await tx`
      with top as (
        select s.id as subject_id, t.id as topic_id from public.subjects s
        cross join lateral (select id from public.topics where subject_id = s.id and active order by sort_order, name limit 3) t
      )
      select top.subject_id, top.topic_id,
        (select count(distinct q.content_hash)::int from public.questions q where q.topic_id = top.topic_id and q.status = 'published') as bank,
        (select count(*)::int from private.free_questions f join public.questions q on q.id = f.question_id where q.topic_id = top.topic_id) as inset
      from top`;
    // A bank topic that shares questions' text with another can lose a few to the one-copy rule.
    const short = thin.filter((r) => r.inset < Math.min(20, r.bank) - 2);
    check("each of the first three topics has 20 in the set, or all it has", short.length === 0, short);
    const [{ missed }] = await tx`select count(distinct q.content_hash)::int as missed from public.questions q
      where q.subject_id = 'english' and q.status = 'published' and q.context_id is not null
        and not exists (select 1 from private.free_questions f join public.questions x on x.id = f.question_id where x.content_hash = q.content_hash)`;
    check("English keeps its passage questions", missed === 0, missed);
    const freeSet = new Set((await tx`select question_id from private.free_questions`).map((r) => r.question_id));
    const fromSet = (session) => session.questions.every((q) => freeSet.has(q.question.id));

    const topics = await tx`select id from public.topics where subject_id = 'physics' and active order by sort_order, name limit 4`;

    await as(FREE);
    const quick = await rpc("start_session", [{ mode: "quick_five", subjectIds: ["physics"] }]);
    check("free Quick Five draws from the set", quick.questions.length === 5 && fromSet(quick));
    const all = await rpc("start_session", [{ mode: "subject", subjectIds: ["physics"], count: 20 }]);
    check("free All topics draws from the set", all.questions.length === 20 && fromSet(all), all.questions.length);
    const third = await rpc("start_session", [{ mode: "subject", subjectIds: ["physics"], topicId: topics[2].id, count: 5 }]);
    check("the third topic is open, from the set", third.questions.length === 5 && fromSet(third), third.questions.length);
    await refused("the fourth topic is on Premium", "premium_required", (s) => startAs(s, { mode: "subject", subjectIds: ["physics"], topicId: topics[3].id, count: 5 }));
    const mock = await rpc("start_session", [{ mode: "mock", subjectIds: [] }]);
    check("a free mock is full size, from the set", mock.questions.length === 180 && fromSet(mock), mock.questions.length);
    check("the set is not all seen at the start", (await rpc("free_set_seen", ["chemistry"])) === false);

    await as(PAID);
    const wide = await rpc("start_session", [{ mode: "subject", subjectIds: ["physics"], topicId: topics[3].id, count: 5 }]);
    check("Premium opens the fourth topic", wide.questions.length === 5);

    // The community plan is matched exactly -----------------------------------
    await tx.unsafe("reset role");
    const community = JSON.parse(read("../../lib/community/plan-2026-27.json"));
    const labels = new Map((await tx`select subject_id, seq, label from public.plan_topics`).map((r) => [`${r.subject_id}:${r.seq}`, r.label]));
    const streams = [["physics", "chemistry", "biology"], ["physics", "chemistry", "mathematics"], ["accounting", "economics", "commerce"], ["accounting", "economics", "mathematics"], ["government", "literature", "crk"]];
    for (const stream of streams) {
      const [{ items }] = await tx`select private.plan_items(${stream}) as items`;
      const wrong = community.weeks.filter((w) => w.subjects).filter((w) => {
        const want = stream.filter((s) => w.subjects[s]).map((s) => w.subjects[s].label).sort();
        const got = items.filter((i) => i.week === w.week).map((i) => labels.get(i.key)).sort();
        return JSON.stringify(want) !== JSON.stringify(got);
      });
      check(`${stream.join(", ")} matches the community plan`, wrong.length === 0, wrong.map((w) => w.week));
    }
    for (const mix of [["physics", "chemistry", "government"], ["physics", "government", "mathematics"], ["biology", "mathematics", "crk"], ["accounting", "physics", "government"]]) {
      const [{ items }] = await tx`select private.plan_items(${mix}) as items`;
      const keys = items.map((i) => i.key).filter((k) => !k.endsWith(":revision"));
      const perWeek = Array.from({ length: 13 }, (_, i) => items.filter((x) => x.week === i + 1).length);
      check(`${mix.join(", ")}: two topics a week, none repeated`, perWeek.every((n) => n === 2) && new Set(keys).size === keys.length, { perWeek, keys: keys.length });
      for (const subject of mix) {
        const seqs = keys.filter((k) => k.startsWith(`${subject}:`)).map((k) => Number(k.split(":")[1]));
        const [{ percent }] = await tx`select 100.0 * private.plan_covered(${subject}, ${seqs}) / count(distinct content_hash) as percent
                                       from public.questions where subject_id = ${subject} and status = 'published'`;
        check(`${mix.join(", ")}: ${subject} covers most of its bank`, Number(percent) >= 65, Number(percent));
      }
    }

    // Building and playing ----------------------------------------------------
    await as(FREE);
    const before = await rpc("plan_get");
    check("no plan before it is built", before.plan === null && before.currentWeek === 1, before);
    await refused("no plan, no plan round", "invalid_plan_topic", (s) => startAs(s, { mode: "subject", subjectIds: ["physics"], planKey: "physics:1", planWeek: 1 }));
    const built = await rpc("plan_build");
    const weeks = built.plan.weeks;
    check("14 weeks, weeks 1 and 2 open", weeks.length === 14 && weeks.filter((w) => w.open).map((w) => w.week).join() === "1,2", weeks.map((w) => w.open));
    check("week 1 has two topics", weeks[0].topics.map((t) => t.label).join("|") === "Measurements and motion|Atomic structure and bonding", weeks[0].topics);
    check("coverage for each subject", built.plan.coverage.length === 3 && built.plan.coverage.every((c) => c.percent >= 65), built.plan.coverage);

    const config = { mode: "subject", subjectIds: ["physics"], planKey: "physics:1", planWeek: 1 };
    const first = await rpc("start_session", [config]);
    check("a plan round is 10 questions", first.questions.length === 10, first.questions.length);
    const resumed = await rpc("start_session", [config]);
    check("starting again continues the same round", resumed.id === first.id);
    await tx.unsafe("reset role");
    const pool = new Set((await tx`select question_id from private.plan_questions where key = 'physics:1'`).map((r) => r.question_id));
    check("a free plan round comes from the topic's fixed 25", pool.size === 25 && first.questions.every((q) => pool.has(q.question.id)), pool.size);

    await as(FREE);
    let result = await finish(FREE, first, 5);
    check("50% earns no star", result.reward.plan.percent === 50 && result.reward.plan.starsAfter === 0, result.reward.plan);
    for (const [right, stars] of [[6, 1], [7, 2], [8, 3], [2, 3]]) {
      await as(FREE);
      const round = await rpc("start_session", [config]);
      result = await finish(FREE, round, right);
      check(`${right} of 10 leaves ${stars} star(s)`, result.reward.plan.starsAfter === stars, result.reward.plan);
    }
    const now = await rpc("plan_get");
    const done = now.plan.weeks[0].topics[0];
    check("stars and best score show on the plan", done.stars === 3 && done.best === 80, done);

    await refused("week 3 is on Premium", "premium_required", (s) => startAs(s, { mode: "subject", subjectIds: ["chemistry"], planKey: "chemistry:2", planWeek: 3 }));
    await refused("a topic not in that week", "invalid_plan_topic", (s) => startAs(s, { mode: "subject", subjectIds: ["physics"], planKey: "physics:9", planWeek: 1 }));

    // The path uses the same table.
    await tx.unsafe("reset role");
    const [unit] = await tx`select id from public.path_units where subject_id = 'physics' and active
      and id in (select (x ->> 'id')::uuid from jsonb_array_elements(private.path_subject(null, 'physics')) x where (x ->> 'syllabusRank')::int = 1)`;
    await as(FREE);
    const unitRound = await rpc("start_session", [{ mode: "subject", subjectIds: ["physics"], unitId: unit.id, count: 10 }]);
    const unitResult = await finish(FREE, unitRound, 8);
    check("one path round at 80% earns 3 stars", unitResult.reward.path?.starsAfter === 3, unitResult.reward.path);
    check("the path shows the best round", (await rpc("get_path", ["physics"])).units.find((u) => u.id === unit.id).percent >= 80);

    // Community quizzes -------------------------------------------------------
    await tx.unsafe("reset role");
    for (const [code, week] of [["ZZW1", 1], ["ZZW3", 3]]) {
      await tx`insert into public.quizzes (code, kind, title, week, opens_at, closes_at) values (${code}, 'weekly', 'Test', ${week}, now() - interval '1 hour', now() + interval '1 day')`;
      await tx`insert into public.quiz_questions (quiz_id, position, subject_id, question, correct_option)
               select id, 1, 'physics', '{}'::jsonb, 'A' from public.quizzes where code = ${code}`;
    }
    await as(PAID);
    check("no plan, no quiz", (await rpc("quiz_access", ["ZZW1"])) === "plan_required");
    await refused("no plan: starting is refused", "plan_required", (s) => s`select public.quiz_start('ZZW1', 'Ada', array['physics'])`);
    await rpc("plan_build");
    check("Premium takes any week", (await rpc("quiz_access", ["ZZW3"])) === "ok");
    await as(FREE);
    check("a free week's quiz is open", (await rpc("quiz_access", ["ZZW1"])) === "ok");
    check("week 3 asks for Premium", (await rpc("quiz_access", ["ZZW3"])) === "premium_required");
    await refused("week 3: starting is refused", "premium_required", (s) => s`select public.quiz_start('ZZW3', 'Ada', array['physics'])`);

    // Changing subjects -------------------------------------------------------
    await tx.unsafe("reset role");
    await tx`update public.student_subjects set subject_id = 'mathematics' where user_id = ${FREE} and subject_id = 'biology'`;
    await as(FREE);
    check("the plan says the subjects changed", (await rpc("plan_get")).plan.changed === true);
    await moveTo(4);
    await as(FREE);
    const rebuilt = await rpc("plan_build");
    check("a rebuild keeps the free weeks", rebuilt.plan.firstWeek === 1 && rebuilt.plan.changed === false, rebuilt.plan.firstWeek);
    check("past weeks keep Biology", rebuilt.plan.weeks[1].topics.some((t) => t.subjectId === "biology"));
    check("later weeks use Mathematics", rebuilt.plan.weeks.slice(3, 13).every((w) => w.topics.every((t) => t.subjectId !== "biology")));
    check("stars stay", rebuilt.plan.weeks[0].topics[0].stars === 3);

    // Week 14 and after -------------------------------------------------------
    await moveTo(14);
    await as(PAID);
    const last = await rpc("plan_get");
    check("week 14 has three weak topics", last.currentWeek === 14 && last.plan.weeks[13].topics.length === 3, last.plan.weeks[13]);
    await moveTo(15);
    await as(PAID);
    const over = await rpc("plan_get");
    check("after the season the plan is over", over.over === true && over.daysToExam === 0, [over.over, over.daysToExam]);
    await refused("no new plan after the season", "plan_over", (s) => s`select public.plan_build()`);

    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(`${e.message}${e.where ? ` @ ${e.where}` : ""}`);
} finally {
  await sql.end();
}

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  FAIL ${f}`);
process.exit(failures.length ? 1 : 0);
