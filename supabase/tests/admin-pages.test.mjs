// Tests for the mock XP rule and the admin page functions. Runs against the real database inside one transaction
// that is always rolled back; migrations not applied yet are run inside that transaction first.
// Run: npm run db:test:admin
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const migration = (name) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), "utf8");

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
    const [{ applied }] = await tx`select to_regprocedure('public.admin_home(int)') is not null as applied`;
    if (!applied) {
      await tx.unsafe(migration("20261205000001_mock_xp.sql"));
      await tx.unsafe(migration("20261205000002_admin_pages.sql"));
    }
    // Only replaces functions, so it is safe to run again.
    await tx.unsafe(migration("20261208000001_admin_plan_numbers.sql"));

    const as = async (role) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', '{}', true)`;
      await tx.unsafe(`set local role ${role}`);
    };

    // Mock XP, on a real past round replayed as a mock with every answer right or wrong.
    await tx.unsafe("reset role");
    const [round] = await tx`
      select s.id, s.question_count::int as n from public.practice_sessions s
      where s.mode = 'quick_five' and s.status = 'submitted' limit 1`;
    const replay = async (mode, right) => {
      await tx`update public.practice_sessions set status = 'in_progress', mode = ${mode} where id = ${round.id}`;
      await tx`delete from public.practice_answers where session_id = ${round.id}`;
      await tx`
        insert into public.practice_answers (session_id, question_id, user_id, selected_option)
        select sq.session_id, sq.question_id, s.user_id,
               case when ${right} then q.correct_option else case when q.correct_option = 'A' then 'B' else 'A' end end
        from public.practice_session_questions sq
        join public.practice_sessions s on s.id = sq.session_id
        join public.question_solutions q on q.question_id = sq.question_id
        where sq.session_id = ${round.id}`;
      await tx`select private.finalise_session(${round.id}, 'submitted')`;
      const [r] = await tx`select (reward ->> 'xpGained')::int as xp from public.practice_sessions where id = ${round.id}`;
      return r.xp;
    };
    const n = round.n;
    const mockAll = await replay("mock", true);
    check("a mock gives 1 XP per 4 correct plus the two bonuses", mockAll === Math.round(n / 4) + 10, { n, mockAll });
    const mockNone = await replay("mock", false);
    check("a mock with nothing right gives the finishing 5", mockNone === 5, mockNone);
    const quick = await replay("quick_five", true);
    check("other rounds are unchanged", quick === n * 2 + 4, { n, quick });

    for (const call of ["admin_home(14)", "admin_users_page(30)", "admin_ambassadors_page()"]) {
      await as("anon");
      try {
        await tx.savepoint((s) => s.unsafe(`select public.${call}`));
        check(`the app cannot call ${call}`, false, "was allowed");
      } catch (e) {
        check(`the app cannot call ${call}`, e.message.includes("permission denied"), e.message);
      }
    }

    // The new Overview agrees with the old one.
    await as("anon");
    await tx`select public.track_event('zz-test-visitor-9', 'subscribe_tap', '{}'::jsonb)`;
    await as("service_role");
    const [{ home }] = await tx`select public.admin_home(14) as home`;
    const [{ old }] = await tx`select public.admin_overview(14) as old`;
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    check("same funnel as before", same(home.funnel, old.funnel), [home.funnel, old.funnel]);
    check("same practice per day as before", same(home.daily, old.daily), [home.daily.at(-1), old.daily.at(-1)]);
    check("same member numbers as before", same(home.users, old.users), [home.users, old.users]);
    check("subscribe taps are counted", home.subscribe.people >= 1, home.subscribe);
    check("new students add up", home.newcomers.reduce((t, x) => t + x.joined, 0) === home.users.joined, home.newcomers);
    check("new student steps only narrow", home.newcomers.every((x) => x.joined >= x.answered && x.answered >= x.practised && x.answered >= x.returned), home.newcomers);

    const [{ users }] = await tx`select public.admin_users_page(30) as users`;
    check("the student list comes with the boards", Array.isArray(users.users) && users.boards.length === 14, users.boards?.length);
    await as("anon");
    const [{ board }] = await tx`select public.get_leaderboard('week') as board`;
    const week = users.boards.find((b) => b.span === "week" && b.back === 0);
    check("this week's board matches the app", same(week.rows.slice(0, 3).map((r) => r.xp), board.rows.slice(0, 3).map((r) => r.xp)), [week.rows.slice(0, 3), board.rows.slice(0, 3)]);

    await as("service_role");
    // "New" means the same on Overview and Users.
    const [{ month }] = await tx`select public.admin_home(30) as month`;
    check("Users and Overview count new students alike", users.joined_in_period === month.users.joined, [users.joined_in_period, month.users.joined]);

    // Study plan steps, with a plan given to a real student who has none (rolled back with the rest).
    const steps = async () => {
      await as("service_role");
      const [{ h }] = await tx`select public.admin_home(30) as h`;
      return h;
    };
    const before = (await steps()).study_plan;
    check("plan steps only narrow", before.built >= before.practised && before.practised >= before.starred && before.starred >= before.week_done, before);
    await tx.unsafe("reset role");
    const [one] = await tx`
      select s.id, s.user_id from public.practice_sessions s
      join auth.users u on u.id = s.user_id and not u.is_anonymous
      where exists (select 1 from public.practice_answers a where a.session_id = s.id)
        and not exists (select 1 from public.study_plans p where p.user_id = s.user_id)
        and not exists (select 1 from public.plan_stars x where x.user_id = s.user_id)
      limit 1`;
    await tx`
      insert into public.study_plans (user_id, season, first_week, subject_ids, items)
      values (${one.user_id}, private.plan_season(), 1, '{physics}', '[{"week": 1, "subjectId": "physics", "key": "physics:1"}]')`;
    const built = (await steps()).study_plan;
    check("a new plan is counted as built only", built.built === before.built + 1 && built.practised === before.practised && built.week_done === before.week_done, [before, built]);
    await tx.unsafe("reset role");
    await tx`update public.practice_sessions set config = config || '{"planKey": "physics:1", "planWeek": 1}' where id = ${one.id}`;
    await tx`insert into public.plan_stars (user_id, key, stars, best_percent) values (${one.user_id}, 'physics:1', 1, 60)`;
    const after = await steps();
    const won = after.study_plan;
    check("a starred topic moves them through the steps", ["practised", "starred", "week_done"].every((k) => won[k] === before[k] + 1), [before, won]);
    check("plan rounds are their own kind of practice", after.modes.some((m) => m.mode === "plan"), after.modes);
    console.log("study plan now:", JSON.stringify(before));

    const [{ amb }] = await tx`select public.admin_ambassadors_page() as amb`;
    const signups = amb.rows.reduce((t, r) => t + r.signups, 0);
    check("sign-ups per day add up to the list", amb.referrals.reduce((t, r) => t + r.n, 0) === signups, signups);
    check("practised never exceeds sign-ups", amb.rows.every((r) => r.practised <= r.signups), amb.rows);

    console.log("new students:", JSON.stringify(home.newcomers), "likely:", home.likely.length, "ambassador practised:", amb.rows.reduce((t, r) => t + r.practised, 0), "of", signups);
    console.log("last week:", JSON.stringify(users.boards.find((b) => b.span === "week" && b.back === 1).rows.map((r) => r.xp)));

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
