// Tests for the sign-up numbers on a mock result. Runs against the real database inside one transaction that is
// always rolled back; if the migration has not been applied yet it is run inside that transaction first.
// Run: npm run db:test:mock-signup
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });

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
    const [{ applied }] = await tx`select to_regprocedure('public.admin_mock_signup()') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(new URL("../migrations/20261226000005_mock_signup_funnel.sql", import.meta.url), "utf8"));

    await tx.unsafe("set local role anon");
    const send = (visitor, step, reason) =>
      tx`select public.track_event(${visitor}, 'mock_signup', ${tx.json({ code: "ZZSIGNUP", step, ...(reason ? { reason } : {}) })})`;
    for (const step of ["shown", "seen", "tapped", "tried", "done"]) await send("visitor-one", step);
    await send("visitor-two", "shown");
    await send("visitor-two", "shown");
    await send("visitor-two", "seen");
    for (let i = 0; i < 2; i++) {
      await send("visitor-two", "tried");
      await send("visitor-two", "failed", "weak_password");
    }
    await send("visitor-two", "sign_in");
    await tx.unsafe("reset role");

    const [{ n }] = await tx`select admin_mock_signup()->'mocks'->'ZZSIGNUP' as n`;
    check("people, not taps", n.shown === 2 && n.seen === 2 && n.tried === 2, n);
    check("accounts and sign in", n.tapped === 1 && n.done === 1 && n.signIn === 1, n);
    check("reasons count every failure", n.reasons.length === 1 && n.reasons[0].reason === "weak_password" && n.reasons[0].times === 2, n.reasons);

    const [{ open }] = await tx`select has_function_privilege('anon', 'public.admin_mock_signup()', 'execute')
      or has_function_privilege('authenticated', 'public.admin_mock_signup()', 'execute') as open`;
    check("students cannot read the numbers", open === false);
    throw new Rollback();
  });
} catch (err) {
  if (!(err instanceof Rollback)) failures.push(err.message);
} finally {
  await sql.end();
}

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  x ${f}`);
process.exit(failures.length ? 1 : 0);
