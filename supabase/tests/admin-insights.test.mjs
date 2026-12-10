// Tests for the admin Overview insights. Runs against the real database inside one transaction that is always rolled
// back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:insights   (add --print to see the numbers it returned)
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const MIGRATION = new URL("../migrations/20261210000001_admin_insights.sql", import.meta.url);

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed++;
  else failures.push(`${name}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
}
class Rollback extends Error {}
let seen;

try {
  await sql.begin(async (tx) => {
    await tx.unsafe("set local lock_timeout = '3s'");
    const [{ applied }] = await tx`select to_regprocedure('private.admin_insights(int)') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(MIGRATION, "utf8"));

    // Only replaces functions, so it is safe to run again.
    await tx.unsafe(readFileSync(new URL("../migrations/20261210000002_install_steps.sql", import.meta.url), "utf8"));

    const as = async (role) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', '{}', true)`;
      await tx.unsafe(`set local role ${role}`);
    };

    await as("anon");
    let blocked = false;
    try {
      await tx.savepoint((s) => s`select public.admin_home(7)`);
    } catch {
      blocked = true;
    }
    check("the app cannot read the admin numbers", blocked);

    // A member who joins now, is shown the prompt and installs.
    await tx.unsafe("reset role");
    const [member] = await tx`
      select p.id from public.profiles p join auth.users u on u.id = p.id
      where p.onboarded_at is not null and not u.is_anonymous limit 1`;
    await tx`delete from public.events where user_id = ${member.id} and name in ('install_step', 'reminder_ask')`;
    await as("service_role");
    const [{ r: before }] = await tx`select public.admin_home(7) as r`;
    await tx.unsafe("reset role");
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: member.id, role: "authenticated" })}, true)`;
    await tx.unsafe("set local role authenticated");
    for (const [name, props] of [["install_step", { step: "offered" }], ["install_step", { step: "offered" }], ["install_step", { step: "opened" }], ["reminder_ask", { where: "results" }]]) {
      await tx`select public.track_event('zz-test-visitor-2', ${name}, ${tx.json(props)})`;
    }

    await as("service_role");
    const [{ r }] = await tx`select public.admin_home(7) as r`;
    seen = r;
    const i = r.insights;
    check("the older numbers are still there", r.users && r.funnel && r.newcomers && r.study_plan, Object.keys(r));
    check(
      "rounds add up per feature",
      i.features.every((f) => f.finished + f.unanswered <= f.started),
      i.features,
    );

    await tx.unsafe("reset role");
    const [raw] = await tx`
      select count(*)::int as started, count(distinct user_id)::int as people from public.practice_sessions
      where mode = 'quick_five' and started_at >= ((now() at time zone 'Africa/Lagos')::date - 6)::timestamp at time zone 'Africa/Lagos'`;
    const quick = i.features.find((f) => f.feature === "quick_five") ?? { started: 0, people: 0 };
    check("Quick Five matches the rounds table", quick.started === raw.started && quick.people === raw.people, { quick, raw });
    check("no more people return than joined", i.cohorts.every((c) => c.back <= c.joined && c.week2 <= c.joined && c.practised <= c.joined), i.cohorts);
    check("reminder groups hold their returners", i.reminders.on_back <= i.reminders.on && i.reminders.off_back <= i.reminders.off, i.reminders);
    const steps = (x) => x.insights.install;
    const more = (k) => steps(r)[k] - steps(before)[k];
    check("install steps count members once", more("offered") === 1 && more("installed") === 1 && more("asked") === 1 && more("tapped") === 0, steps(r));
    const c = steps(r).compare;
    check("comparison groups hold their returners", c.installed_back <= c.installed && c.other_back <= c.other, c);
    check("six score counts", Array.isArray(i.scores) && i.scores.length === 6, i.scores);
    check("the top ambassador is part of the referred", !i.sources.top || i.sources.top.joined <= i.sources.referred, i.sources);
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) throw e;
}

await sql.end();
if (process.argv.includes("--print")) {
  const { likely, daily, ...rest } = seen;
  console.log(JSON.stringify({ ...rest, daily, likely: [] }));
}
console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  x ${f}`);
process.exit(failures.length ? 1 : 0);
