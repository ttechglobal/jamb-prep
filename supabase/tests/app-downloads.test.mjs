// Tests what the mobile and desktop app may download, against the real database inside one transaction that is
// always rolled back; migrations not applied yet are run inside that transaction first.
// Run: npm run db:test:app-downloads
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const FREE = "00000000-0000-4000-8000-0000000000f1";
const PAID = "00000000-0000-4000-8000-0000000000f2";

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
    const [{ applied }] = await tx`select coalesce(pg_get_functiondef(to_regprocedure('public.sync_questions(text,timestamptz,uuid,uuid,integer)')), '') like '%free_ids%' as applied`;
    if (!applied) await tx.unsafe(read("../migrations/20261213000002_free_downloads.sql"));

    for (const [id, name] of [[FREE, "free"], [PAID, "paid"]]) {
      await tx`insert into auth.users (id, aud, role, email, is_anonymous) values (${id}, 'authenticated', 'authenticated', ${`dl-${name}@example.test`}, false)`;
      await tx`insert into public.profiles (id) values (${id}) on conflict do nothing`;
    }
    await tx`update public.profiles set premium_until = now() + interval '1 year' where id = ${PAID}`;
    const [{ total }] = await tx`select count(*)::int as total from public.questions q join public.question_solutions s on s.question_id = q.id where q.subject_id = 'physics' and q.status = 'published' and s.correct_option is not null`;

    const download = async (user) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: user, role: "authenticated", is_anonymous: false })}, true)`;
      await tx.unsafe("set local role authenticated");
      const all = [];
      let since = null, after = null, scope;
      for (let page = 0; page < 60; page++) {
        const [{ r }] = await tx`select public.sync_questions('physics', ${since}::timestamptz, ${after}::uuid, null, 500) as r`;
        all.push(...r.questions);
        scope = r.scope;
        if (r.done || !r.next) break;
        ({ since, after } = r.next);
      }
      return { all, scope };
    };

    const free = await download(FREE);
    const paid = await download(PAID);
    check("a free account gets no more than the free set", free.all.length > 0 && free.all.length <= 100, free.all.length);
    check("everything it gets is marked free", free.all.every((q) => q.free === true));
    check("and says it is the free scope", free.scope?.startsWith("free:"), free.scope);
    check("Premium gets the whole subject", paid.all.length === total && paid.scope === "all", { got: paid.all.length, total, scope: paid.scope });
    check("Premium questions say which are in the free set", paid.all.filter((q) => q.free).length === free.all.length, paid.all.filter((q) => q.free).length);
    // A school computer: the free set until the admin approves it, then everything.
    const DEVICE = "00000000-0000-4000-8000-0000000000d1";
    const school = async () => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', '', true)`;
      await tx.unsafe("set local role anon");
      const [{ r }] = await tx`select public.sync_questions('physics', null, null, ${DEVICE}::uuid, 500) as r`;
      return r;
    };
    await tx.unsafe("reset role");
    const [{ school_id }] = await tx`select (public.register_school_device(${DEVICE}::uuid, 'Test School', '08000000999', 'Lagos', 'Ikeja', 'TS', 1) ->> 'school_id')::uuid as school_id`;
    const waiting = await school();
    check("an unapproved school computer gets the free set", waiting.scope?.startsWith("free:") && waiting.questions.length === free.all.length, { scope: waiting.scope, got: waiting.questions.length });
    await tx.unsafe("reset role");
    await tx.unsafe("set local role authenticated");
    const refused = await tx.savepoint((s) => s`select public.admin_approve_school(${school_id}::uuid)`).then(() => false, () => true);
    check("a signed-in account cannot approve a school", refused);
    await tx.unsafe("reset role");
    await tx`select public.admin_approve_school(${school_id}::uuid)`;
    check("an approved one gets everything", (await school()).scope === "all");
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(`stopped: ${e.message}`);
}
await sql.end();

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
