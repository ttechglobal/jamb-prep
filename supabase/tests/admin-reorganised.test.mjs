// Tests for the reorganised admin. Runs against the real database inside one transaction that is always rolled back;
// if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:reorganised   (add --print to see the counts and timings)
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const MIGRATION = new URL("../migrations/20261231000002_admin_reorganised.sql", import.meta.url);
const WINDOWED = ["admin_today_page", "admin_students_page", "admin_growth", "admin_money", "admin_questions_page"];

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
    const [{ applied }] = await tx`select to_regprocedure('public.admin_waiting()') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(MIGRATION, "utf8"));

    const as = async (role) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', '{}', true)`;
      await tx.unsafe(`set local role ${role}`);
    };
    const calls = [...WINDOWED.map((f) => `public.${f}(2027, '7d')`), "public.admin_waiting()", "public.admin_find_student('ada')", "public.checked_keys"];
    for (const role of ["anon", "authenticated"]) {
      await as(role);
      for (const call of calls) {
        let blocked = false;
        try {
          await tx.savepoint((s) => s.unsafe(`select * from ${call}`));
        } catch {
          blocked = true;
        }
        check(`${role} cannot use ${call}`, blocked);
      }
    }

    await as("service_role");
    const took = {};
    const get = async (fn, range) => {
      const at = performance.now();
      const [{ r }] = await tx.unsafe(`select public.${fn}($1::int, $2::text) as r`, [null, range]);
      took[`${fn} ${range}`] = Math.round(performance.now() - at);
      return r;
    };
    const today = await get("admin_today_page", "today");
    const week = await get("admin_today_page", "7d");
    const year = await get("admin_today_page", "all");
    check("used grows with the range", today.used <= week.used && week.used <= year.used, [today.used, week.used, year.used]);
    for (const [label, p] of [["today", today], ["week", week], ["year", year]]) {
      check(`${label}: everyone who practised also used the app`, p.active <= p.used && p.used <= p.members, [p.active, p.used, p.members]);
      check(`${label}: on the phone app is part of used`, p.on_app <= p.used);
      check(`${label}: the practised list matches the number`, p.practised.length === Math.min(p.active, 200), [p.practised.length, p.active]);
      check(`${label}: the new list matches the number`, p.newcomers.length === Math.min(p.joined, 200), [p.newcomers.length, p.joined]);
    }
    check("today is compared with yesterday", today.active_before !== null && today.used_before !== null && today.revenue_before !== null);
    check("the whole year has nothing before it", year.used_before === null && year.revenue_before === null);

    await tx.unsafe("reset role");
    const [y] = await tx`
      select (select count(distinct a.user_id)::int from public.practice_answers a join public.profiles p on p.id = a.user_id join auth.users u on u.id = p.id
              where (a.answered_at at time zone 'Africa/Lagos')::date = (now() at time zone 'Africa/Lagos')::date and p.onboarded_at is not null and not u.is_anonymous) as today,
             (select count(distinct a.user_id)::int from public.practice_answers a join public.profiles p on p.id = a.user_id join auth.users u on u.id = p.id
              where (a.answered_at at time zone 'Africa/Lagos')::date = (now() at time zone 'Africa/Lagos')::date - 1 and p.onboarded_at is not null and not u.is_anonymous) as yesterday`;
    check("practised today is counted by the Lagos day", y.today === today.active, [y.today, today.active]);
    check("the day before is the whole of yesterday", y.yesterday === today.active_before, [y.yesterday, today.active_before]);
    await as("service_role");

    const students = await get("admin_students_page", "30d");
    check("students match the members on Today", students.total === year.members, [students.total, year.members]);
    check("every member has one source", Object.keys(students.sources).length === students.total);
    check("active members are among them", students.active.length <= students.total && students.joined.length <= students.total);
    const month = await get("admin_today_page", "30d");
    check("active and new students match Today for the same range", students.active.length === month.active && students.joined.length === month.joined, [students.active.length, month.active, students.joined.length, month.joined]);

    const growth = await get("admin_growth", "all");
    const sum = (key) => growth.sources.reduce((n, s) => n + s[key], 0);
    check("sources add up to those who joined", sum("joined") === growth.joined && growth.joined === year.joined, [sum("joined"), growth.joined, year.joined]);
    check("coming back is part of practising, which is part of joining", growth.sources.every((s) => s.came_back <= s.practised && s.practised <= s.joined));

    const money = await get("admin_money", "all");
    check("money in matches Today", Number(money.in_kobo) === Number(year.revenue_kobo), [money.in_kobo, year.revenue_kobo]);
    check("the payments listed add up", money.payments.reduce((n, p) => n + p.kobo, 0) === Number(money.in_kobo));
    check("the paid out list adds up", money.paid_out.reduce((n, p) => n + p.kobo, 0) === Number(money.out_kobo));

    const waiting = (await tx`select public.admin_waiting() as r`)[0].r;
    check("waiting payouts and rewards match Money", waiting.payouts.n === money.payouts.length && waiting.rewards.n === money.rewards.length, waiting);
    const questions = await get("admin_questions_page", "all");
    const before = (await tx`select public.admin_subjects() as r`)[0].r;
    check("doubtful keys are the same ones as before", waiting.keys.n >= questions.suspect.length && questions.suspect.length === Math.min(waiting.keys.n, 20) && (waiting.keys.n > 20 || before.suspect.length === waiting.keys.n), [waiting.keys.n, questions.suspect.length, before.suspect.length]);
    if (questions.suspect.length) {
      await tx`insert into public.checked_keys (question_id) values (${questions.suspect[0].id})`;
      const after = (await tx`select public.admin_waiting() as r`)[0].r;
      check("a checked key stops being asked about", after.keys.n === waiting.keys.n - 1, [after.keys.n, waiting.keys.n]);
    }

    const find = async (q) => (await tx`select public.admin_find_student(${q}) as r`)[0].r;
    const someone = students.users.find((u) => u.name && u.name.length > 3);
    check("finds a student by name", (await find(someone.name)).some((u) => u.id === someone.id));
    const phone = students.users.find((u) => /^234\d{10}@/.test(u.email ?? ""));
    if (phone) check("finds a student by phone, typed with a 0", (await find(`0${phone.email.slice(3, 13)}`)).some((u) => u.id === phone.id));
    check("one letter finds nobody", (await find("a")).length === 0);

    if (process.argv.includes("--print")) {
      const n = (p) => ({ used: p.used, usedBefore: p.used_before, practised: p.active, joined: p.joined, app: p.on_app, guests: p.guests });
      console.log({ today: n(today), week: n(week), year: n(year) });
      console.log("sources", growth.sources, "waiting", waiting);
      console.log("ms", took);
    }
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(`${e.message}${e.position ? ` at ${e.position}` : ""}`);
} finally {
  await sql.end();
}

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  FAIL ${f}`);
process.exit(failures.length ? 1 : 0);
