// Tests for the JAMB novel and the dated price. Runs against the real database inside one transaction that is
// always rolled back; migrations not applied yet are run inside that transaction first.
// Run: npm run db:test:novel
// Nothing is kept, but run it at a quiet time: a first run creates the tables inside the transaction.
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const migration = (name) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), "utf8");
const GUEST = "00000000-0000-4000-8000-0000000000c1";
const FREE = "00000000-0000-4000-8000-0000000000c2";
const PAID = "00000000-0000-4000-8000-0000000000c3";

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
    const [{ applied }] = await tx`select to_regclass('public.novel_chapters') is not null as applied`;
    if (!applied) {
      await tx.unsafe(migration("20261207000001_price_by_date.sql"));
      await tx.unsafe(migration("20261207000002_jamb_novel.sql"));
    }
    const [{ banked }] = await tx`select to_regclass('public.novel_questions') is not null as banked`;
    if (!banked) await tx.unsafe(migration("20261208000002_novel_questions.sql"));
    // A known bank: twelve questions each for the whole book (0) and chapters 1 to 3.
    await tx`delete from public.novel_questions`;
    await tx`insert into public.novel_questions (id, chapter, question, options, answer, why, page)
      select 't' || c || '-' || n, c, 'q', '["a","b","c","d"]'::jsonb, 0, 'w', 1 from generate_series(0, 3) c, generate_series(1, 12) n`;

    await tx`insert into auth.users (id, aud, role, email, is_anonymous) values
      (${GUEST}, 'authenticated', 'authenticated', 'novel-guest@example.test', true),
      (${FREE}, 'authenticated', 'authenticated', 'novel-free@example.test', false),
      (${PAID}, 'authenticated', 'authenticated', 'novel-paid@example.test', false)`;
    for (const id of [FREE, PAID]) await tx`insert into public.profiles (id) values (${id}) on conflict do nothing`;

    // The dated price: the default amount, then one given by hand.
    await tx`select public.admin_grant_premium(${PAID})`;
    const [pay] = await tx`select amount_kobo from public.payments where user_id = ${PAID}`;
    const [{ due }] = await tx`select case when now() < timestamptz '2027-01-01 00:00:00+01' then 150000 else 250000 end as due`;
    check("the default amount follows the date", pay.amount_kobo === due, pay);

    const question = { question: "q", options: ["a", "b"], answer: 0, why: "w" };
    for (const n of [1, 3]) {
      await tx`update public.novel_chapters set content = ${tx.json({ questions: [question, question] })} where number = ${n}`;
    }
    await tx`update public.novel_chapters set content = null where number = 2`;

    const as = async (user, anonymous = false) => {
      await tx.unsafe("reset role");
      const claims = user ? { sub: user, role: "authenticated", is_anonymous: anonymous } : {};
      await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`;
      await tx.unsafe(`set local role ${user ? "authenticated" : "anon"}`);
    };
    const refused = async (name, run, expected) => {
      try {
        await tx.savepoint(run);
        check(name, false, "was allowed");
      } catch (e) {
        check(name, e.message.includes(expected), e.message);
      }
    };

    await as(null);
    const [{ list }] = await tx`select public.novel_list() as list`;
    check("a visitor sees all eleven titles", list.length === 11 && list[0].ready === true && list[1].ready === false, list.slice(0, 2));
    const [{ one }] = await tx`select public.novel_chapter(1) as one`;
    check("chapter 1 is free", one.content.questions.length === 2, one);
    await refused("chapter 3 needs Premium", (s) => s`select public.novel_chapter(3)`, "premium_required");
    await refused("the table is closed", (s) => s`select * from public.novel_chapters`, "permission denied");
    await refused("a visitor cannot finish", (s) => s`select public.novel_finish(1, 2)`, "permission denied");

    const [{ round }] = await tx`select public.novel_practice(1) as round`;
    check("practice on chapter 1 is free", round.length === 10 && round.every((q) => q.id.startsWith("t1-")), round.length);
    const [{ fresh }] = await tx`select public.novel_practice(1, ${round.map((q) => q.id)}) as fresh`;
    check("unseen questions come first", fresh.filter((q) => !round.some((r) => r.id === q.id)).length === 2, fresh.map((q) => q.id));
    await refused("practice on chapter 3 needs Premium", (s) => s`select public.novel_practice(3)`, "premium_required");
    await refused("a visitor has no mock", (s) => s`select public.novel_mock()`, "permission denied");
    await refused("the bank is closed", (s) => s`select * from public.novel_questions`, "permission denied");

    await as(GUEST, true);
    await refused("a guest earns no XP", (s) => s`select public.novel_finish(1, 2)`, "account_required");

    await as(FREE);
    await refused("a free account cannot read chapter 3", (s) => s`select public.novel_chapter(3)`, "premium_required");
    await refused("a free account has no mock", (s) => s`select public.novel_mock()`, "premium_required");
    await refused("a free account cannot finish chapter 3", (s) => s`select public.novel_finish(3, 1)`, "premium_required");
    await refused("a score above the total", (s) => s`select public.novel_finish(1, 3)`, "invalid_score");
    await refused("a chapter not written yet", (s) => s`select public.novel_finish(2, 0)`, "not_found");
    const [{ first }] = await tx`select public.novel_finish(1, 1) as first`;
    check("XP the first time", first.awarded === 20, first);
    const [{ second }] = await tx`select public.novel_finish(1, 2) as second`;
    check("no XP twice", second.awarded === 0, second);
    await tx`select public.novel_finish(1, 0)`;
    const [{ mine }] = await tx`select public.novel_list() as mine`;
    check("the best score is kept", mine[0].best === 2 && mine[0].total === 2, mine[0]);

    await as(PAID);
    const [{ three }] = await tx`select public.novel_chapter(3) as three`;
    check("Premium reads chapter 3", three.number === 3, three);
    const [{ mock }] = await tx`select public.novel_mock() as mock`;
    const groups = new Set(mock.map((q) => q.id.split("-")[0]));
    check("Premium gets a mock of 20 from every group", mock.length === 20 && new Set(mock.map((q) => q.id)).size === 20 && groups.size === 4, [mock.length, groups.size]);
    const [{ paidRound }] = await tx`select public.novel_practice(3) as "paidRound"`;
    check("Premium practises chapter 3", paidRound.length === 10, paidRound.length);
    const [{ theirs }] = await tx`select public.novel_list() as theirs`;
    check("scores are per student", theirs[0].best === null, theirs[0]);

    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(e.message);
} finally {
  await sql.end();
}

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  FAIL ${f}`);
process.exit(failures.length ? 1 : 0);
