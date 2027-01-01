// Tests for the 3 free Premium days, the two plans and the 15-minute "studying now" count. Runs against the real
// database inside one transaction that is always rolled back; if the migration has not been applied yet it is run
// inside that transaction first. Run: npm run db:test:free-days. It locks profiles until it rolls back (a second or
// two), so not at a busy time.
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const uid = (n) => `00000000-0000-4000-8000-0000000000${n}`;
const [NEW, GUEST, WAITING, OLD] = [uid("f1"), uid("f2"), uid("f3"), uid("f4")];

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
    const [{ applied }] = await tx`select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'trial_until') as applied`;
    // An account that was there before: made before the migration when it is being tried out.
    if (!applied) {
      await tx`insert into auth.users (id, aud, role, email, is_anonymous, email_confirmed_at) values (${OLD}, 'authenticated', 'authenticated', 'free-old@example.test', false, now())`;
      await tx.unsafe(readFileSync(new URL("../migrations/20270101000001_plans_and_free_days.sql", import.meta.url), "utf8"));
      await tx`update auth.users set email_confirmed_at = now() where id = ${OLD}`;
    }

    await tx`insert into auth.users (id, aud, role, email, is_anonymous, email_confirmed_at) values
      (${NEW}, 'authenticated', 'authenticated', 'free-new@example.test', false, now()),
      (${GUEST}, 'authenticated', 'authenticated', null, true, null),
      (${WAITING}, 'authenticated', 'authenticated', 'free-waiting@example.test', false, null)`;
    const profile = async (id) => (await tx`select premium_until, trial_until, extract(epoch from premium_until - now())::int as left from public.profiles where id = ${id}`)[0];
    const threeDays = (p) => p.left === 259200 && +p.premium_until === +p.trial_until;

    check("a new account has 3 days", threeDays(await profile(NEW)), await profile(NEW));
    check("a guest has none", (await profile(GUEST)).premium_until === null);
    check("an unconfirmed account has none yet", (await profile(WAITING)).premium_until === null);
    if (!applied) check("an existing account has none", (await profile(OLD)).premium_until === null);

    await tx`update auth.users set email_confirmed_at = now() where id = ${WAITING}`;
    check("confirming starts them", threeDays(await profile(WAITING)));
    await tx`update auth.users set email = 'free-guest@example.test', email_confirmed_at = now() where id = ${GUEST}`;
    check("a guest still a guest has none", (await profile(GUEST)).premium_until === null);
    await tx`update auth.users set is_anonymous = false where id = ${GUEST}`;
    check("a guest becoming an account has 3 days", threeDays(await profile(GUEST)));

    await tx`update public.profiles set premium_until = null where id = ${NEW}`;
    await tx`update auth.users set email_confirmed_at = now() where id = ${NEW}`;
    check("they are given once", (await profile(NEW)).premium_until === null);

    const months = async (id, n) => {
      const [before] = await tx`select greatest(coalesce(premium_until, now()), now()) as at from public.profiles where id = ${id}`;
      await tx`select public.admin_grant_premium(${id}, null, null, ${n})`;
      const [r] = await tx`select abs(extract(epoch from premium_until - (${before.at}::timestamptz + make_interval(months => ${n})))) < 1 as ok from public.profiles where id = ${id}`;
      const [pay] = await tx`select amount_kobo, note from public.payments where user_id = ${id} order by paid_at desc limit 1`;
      return { ok: r.ok, ...pay };
    };
    const two = await months(GUEST, 2);
    check("2 months are added on top of the free days, at N1,500", two.ok && two.amount_kobo === 150000 && two.note.includes("2 months"), two);
    const six = await months(NEW, 6);
    check("6 months", six.ok && six.note.includes("6 months"), six);
    await tx`select public.admin_grant_premium(p_user => ${WAITING}, p_amount_kobo => 150000)`;
    check("the admin page in use now still works", true);

    await tx.unsafe("savepoint bad");
    const refused = await tx`select public.admin_grant_premium(${NEW}, 100, null, 3)`.then(() => false, () => true);
    await tx.unsafe("rollback to savepoint bad");
    check("only 2 or 6 months", refused);

    // Studying now
    await tx`insert into public.app_presence (user_id, seen_at) values (${NEW}, now() - interval '20 minutes'), (${WAITING}, now() - interval '10 minutes')
      on conflict (user_id) do update set seen_at = excluded.seen_at`;
    const [{ n: recent }] = await tx`select count(*)::int as n from public.app_presence where seen_at > now() - interval '15 minutes' and user_id <> ${GUEST}`;
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: GUEST, role: "authenticated" })}, true)`;
    await tx.unsafe("set local role authenticated");
    const [{ r: count }] = await tx`select public.presence_ping() as r`;
    check("counts the last 15 minutes and the caller", count === recent + 1, { count, recent });
    const writable = await tx.unsafe("update public.profiles set trial_until = now() where id = auth.uid()").then((r) => r.count > 0, () => false);
    check("a student cannot change their free days", !writable);

    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(e.message);
}
await sql.end();
console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  ✗ ${f}`);
process.exit(failures.length ? 1 : 0);
