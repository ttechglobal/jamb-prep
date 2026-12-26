// Tests for the one free monthly mock and the two-friends rule. Runs against the real database inside one transaction
// that is always rolled back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:mock-limit. It takes a lock on quiz tables until it rolls back: not while a mock is busy.
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const uid = (n) => `00000000-0000-4000-8000-0000000000${n}`;
const GUEST = uid("e1");
const MEMBER = uid("e2");
const PAID = uid("e3");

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
    const [{ applied }] = await tx`select exists (select 1 from information_schema.columns where table_name = 'quizzes' and column_name = 'one_free') as applied`;
    const [{ hubApplied }] = await tx`select to_regprocedure('public.mock_claim(uuid)') is not null as "hubApplied"`;
    if (!hubApplied) await tx.unsafe(readFileSync(new URL("../migrations/20261226000003_mock_month.sql", import.meta.url), "utf8"));
    if (!applied) await tx.unsafe(readFileSync(new URL("../migrations/20261227000001_mock_one_free.sql", import.meta.url), "utf8"));

    await tx`insert into auth.users (id, aud, role, email, is_anonymous) values
      (${GUEST}, 'authenticated', 'authenticated', 'one-guest@example.test', true),
      (${MEMBER}, 'authenticated', 'authenticated', 'one-member@example.test', false),
      (${PAID}, 'authenticated', 'authenticated', 'one-paid@example.test', false)`;
    await tx`update public.profiles set premium_until = now() + interval '1 day' where id = ${PAID}`;
    await tx`update public.profiles set invite_code = 'ZZTEST' where id = ${MEMBER}`;
    for (const [code, oneFree] of [["ZZDEC", false], ["ZZONE", true], ["ZZTWO", true], ["ZZTHREE", true]]) {
      const [{ id }] = await tx`insert into public.quizzes (code, kind, title, opens_at, closes_at, max_subjects, open_to_all, one_free)
        values (${code}, 'mock', ${code}, now() - interval '1 hour', now() + interval '1 hour', 1, true, ${oneFree}) returning id`;
      await tx`insert into public.quiz_questions (quiz_id, position, subject_id, question, correct_option)
        values (${id}, 1, 'english', ${tx.json({ id: "o1", subjectId: "english", stem: [], options: [] })}, 'B')`;
    }

    const as = async (user, anonymous = false) => {
      await tx.unsafe("reset role");
      const claims = user ? { sub: user, role: "authenticated", is_anonymous: anonymous } : {};
      await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`;
      await tx.unsafe(`set local role ${user ? "authenticated" : "anon"}`);
    };
    const access = async (code) => (await tx`select public.quiz_access(${code}) as r`)[0].r;
    const info = async (code) => (await tx`select public.quiz_info(${code}) as r`)[0].r;
    const start = async (code) => {
      try {
        await tx.savepoint((sp) => sp`select public.quiz_start(${code}, 'Ada', ${["english"]})`);
        return "ok";
      } catch (e) {
        return e.message;
      }
    };
    // A friend signs up with the member's invite code, the way the app does it.
    const friend = async (n, confirmed = "2027-01-02") => {
      await tx.unsafe("reset role");
      await tx`insert into auth.users (id, aud, role, email, is_anonymous, email_confirmed_at, raw_user_meta_data)
        values (${uid(n)}, 'authenticated', 'authenticated', ${`one-friend-${n}@example.test`}, false, ${confirmed}, ${tx.json({ referral_code: "ZZTEST" })})`;
    };

    await as(null);
    check("a new visitor may start", (await access("ZZONE")) === "ok");

    await as(GUEST, true);
    check("a guest takes December", (await start("ZZDEC")) === "ok");
    check("December does not use the free one", (await start("ZZONE")) === "ok");
    check("a guest's second mock is refused", (await access("ZZTWO")) === "mock_used" && (await start("ZZTWO")) === "mock_used");
    check("the one taken can be resumed", (await start("ZZONE")) === "ok");
    check("December stays open", (await access("ZZDEC")) === "ok");

    await as(MEMBER);
    check("an account gets one", (await start("ZZONE")) === "ok");
    check("then it is used up", (await access("ZZTWO")) === "mock_used");
    await friend("f1", "2026-12-28");
    await friend("f2");
    const [{ n }] = await tx`select count(*)::int as n from public.profiles where invited_by = ${MEMBER}`;
    check("sign-up with a code records the inviter", n === 2, n);
    await as(MEMBER);
    check("one friend since January is not enough", (await access("ZZTWO")) === "mock_used" && (await info("ZZTWO")).meter.friends === 1);
    await friend("f3");
    await as(MEMBER);
    check("two friends open one more", (await start("ZZTWO")) === "ok");
    check("and only one", (await access("ZZTHREE")) === "mock_used");

    // A guest's mock moved into an account counts as that account's mock.
    const [{ hub }] = await tx`select to_regprocedure('public.mock_claim(uuid)') is not null as hub`;
    if (hub) {
      const LATE = uid("e4");
      await tx.unsafe("reset role");
      await tx`insert into auth.users (id, aud, role, email, is_anonymous) values (${LATE}, 'authenticated', 'authenticated', 'one-late@example.test', false)`;
      await as(GUEST, true);
      const [{ ticket }] = await tx`select public.mock_ticket() as ticket`;
      await as(LATE);
      const [{ moved }] = await tx`select public.mock_claim(${ticket}) as moved`;
      check("the guest's mocks move to the account", moved === 2, moved);
      check("and count as its free mock", (await access("ZZTWO")) === "mock_used");
    }

    await as(PAID);
    check("premium takes every mock", (await start("ZZONE")) === "ok" && (await start("ZZTWO")) === "ok" && (await start("ZZTHREE")) === "ok");
    check("premium is not metered", (await info("ZZONE")).meter === null);
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(e.message);
}
await sql.end();
console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  ${f}`);
process.exit(failures.length ? 1 : 0);
