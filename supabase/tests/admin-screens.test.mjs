// Tests for the redesigned admin pages. Runs against the real database inside one transaction that is always rolled
// back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:screens   (add --print to see counts of what came back)
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const MIGRATION = new URL("../migrations/20261210000003_admin_screens.sql", import.meta.url);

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
    const [{ applied }] = await tx`select to_regprocedure('public.admin_subjects()') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(MIGRATION, "utf8"));

    const as = async (role) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', '{}', true)`;
      await tx.unsafe(`set local role ${role}`);
    };
    for (const role of ["anon", "authenticated"]) {
      await as(role);
      for (const call of ["public.admin_subjects()", "public.admin_home(7)", "public.admin_users_page(30)", "public.admin_ambassadors_page()"]) {
        let blocked = false;
        try {
          await tx.savepoint((s) => s.unsafe(`select ${call}`));
        } catch {
          blocked = true;
        }
        check(`${role} cannot call ${call}`, blocked);
      }
    }

    // A report to look at, so the shape of one is always checked.
    await tx.unsafe("reset role");
    const [q] = await tx`select question_id as id from public.practice_answers limit 1`;
    const [made] = await tx`insert into public.question_reports (question_id, reason) values (${q.id}, 'zz_test') returning id`;

    await as("service_role");
    const [{ s }] = await tx`select public.admin_subjects() as s`;
    const [{ h }] = await tx`select public.admin_home(7) as h`;
    const [{ u }] = await tx`select public.admin_users_page(30) as u`;
    const [{ a }] = await tx`select public.admin_ambassadors_page() as a`;
    // The page marks a report as dealt with using the same role.
    const closed = await tx`update public.question_reports set status = 'resolved' where id = ${made.id} returning id`;
    check("the admin can close a report", closed.length === 1);

    const report = s.reports.find((r) => r.id === made.id);
    check("a report carries its question", report?.question?.stem && report.question.options.length === 4 && /^[A-D]$/.test(report.question.correct), report);
    check("no more answered right than answered", s.subjects.every((x) => x.correct <= x.marked), s.subjects);
    check("weak topics are under half and 10+ people", s.weak.every((x) => x.people >= 10 && x.correct * 2 < x.marked), s.weak);
    check("suspect questions are complete", s.suspect.every((x) => x.stem && x.correct) && s.checked >= s.suspect.length, s.checked);
    check("fourteen days of people", h.today.people.length === 14, h.today.people);
    check("the older numbers are still there", h.users && h.funnel && h.insights && h.newcomers, Object.keys(h));
    check("leaderboards and users are still there", u.users && u.boards, Object.keys(u));
    const [count] = await tx`select public.admin_users_page(30) -> 'total' as total`;
    check("one activity row per member", u.activity.length === new Set(u.activity.map((x) => x.id)).size && u.activity.length >= u.users.length, [u.activity.length, u.users.length, count.total]);
    check("activity adds up", u.activity.every((x) => (x.days === 0) === (x.answered === 0) && x.days <= x.answered), u.activity.slice(0, 3));
    check("no more come back than signed up", a.rows.every((r) => r.came_back <= r.signups), a.rows.length);
    if (process.argv.includes("--print")) {
      const quiet = u.activity.filter((x) => x.days === 1).length;
      console.log({
        today: { ...h.today, people: h.today.people.map((p) => p.people).join(",") },
        weak: s.weak.map((w) => `${w.subject}: ${w.name} ${w.people} ${Math.round((w.correct / w.marked) * 100)}%`),
        reports: s.reports.length - 1,
        suspect: s.suspect.length,
        checked: s.checked,
        members: u.activity.length,
        oneDay: quiet,
        ambassadors: a.rows.map((r) => `${r.signups}/${r.practised}/${r.came_back}`).slice(0, 5),
        userKeys: Object.keys(u),
      });
    }
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) throw e;
}

for (const f of failures) console.log(`FAIL ${f}`);
console.log(`${passed} passed, ${failures.length} failed`);
await sql.end();
process.exit(failures.length ? 1 : 0);
