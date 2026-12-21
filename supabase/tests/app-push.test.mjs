// Tests phone notification registration against the real database inside one transaction that is always rolled
// back; the migration is run inside that transaction first if it is not applied yet.
// Run: npm run db:test:app-push
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const STUDENT = "00000000-0000-4000-8000-0000000000f1";
const OTHER = "00000000-0000-4000-8000-0000000000f2";
const TOKEN = "test-token-".padEnd(60, "x");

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
    await tx.unsafe("set local statement_timeout = '20s'");
    await tx.unsafe("set local idle_in_transaction_session_timeout = '20s'");
    const [{ applied }] = await tx`select to_regclass('public.device_push_tokens') is not null as applied`;
    if (!applied) await tx.unsafe(read("../migrations/20261214000002_device_push_tokens.sql"));

    for (const [id, name] of [[STUDENT, "one"], [OTHER, "two"]]) {
      await tx`insert into auth.users (id, aud, role, email, is_anonymous) values (${id}, 'authenticated', 'authenticated', ${`push-${name}@example.test`}, false)`;
      await tx`insert into public.profiles (id) values (${id}) on conflict do nothing`;
    }

    const as = async (role, user, anonymous = false) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: user, role, is_anonymous: anonymous })}, true)`;
      await tx.unsafe(`set local role ${role}`);
    };
    const refused = async (run) => {
      await tx.unsafe("savepoint s");
      try {
        await run();
        await tx.unsafe("release savepoint s");
        return false;
      } catch {
        await tx.unsafe("rollback to savepoint s");
        return true;
      }
    };
    const owner = async () => {
      await tx.unsafe("reset role");
      const rows = await tx`select user_id from public.device_push_tokens where token = ${TOKEN}`;
      return rows[0]?.user_id ?? null;
    };

    await as("authenticated", STUDENT);
    await tx`select public.register_push_token(${TOKEN})`;
    check("a student registers their phone", (await owner()) === STUDENT);

    await as("authenticated", OTHER);
    await tx`select public.register_push_token(${TOKEN})`;
    check("the next account on the phone takes it over", (await owner()) === OTHER);

    await as("authenticated", STUDENT);
    await tx`select public.unregister_push_token(${TOKEN})`;
    check("nobody else can remove it", (await owner()) === OTHER);

    await as("authenticated", STUDENT);
    check("students cannot read the tokens", await refused(() => tx`select * from public.device_push_tokens`));
    check("students cannot list the audience", await refused(() => tx`select * from public.app_audience()`));
    check("a short token is refused", await refused(() => tx`select public.register_push_token('abc')`));
    await as("authenticated", STUDENT, true);
    check("a guest is refused", await refused(() => tx`select public.register_push_token(${TOKEN})`));
    await as("anon", STUDENT);
    check("signed out is refused", await refused(() => tx`select public.register_push_token(${TOKEN})`));

    await as("service_role", STUDENT);
    const audience = await tx`select * from public.app_audience() where token = ${TOKEN}`;
    check("the server sees the phone", audience.length === 1 && audience[0].user_id === OTHER && audience[0].practised_today === false, audience);
    check("the server can drop a dead token", !(await refused(() => tx`delete from public.device_push_tokens where token = ${TOKEN}`)));

    await as("authenticated", OTHER);
    await tx`select public.register_push_token(${TOKEN})`;
    await tx`select public.unregister_push_token(${TOKEN})`;
    check("a student removes their own phone", (await owner()) === null);

    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(`crashed: ${e.message}`);
} finally {
  await sql.end();
}

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  FAIL ${f}`);
process.exit(failures.length ? 1 : 0);
