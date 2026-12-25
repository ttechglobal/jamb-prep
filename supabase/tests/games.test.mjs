// Tests for game XP and stars. Runs against the real database inside one transaction that is always rolled back;
// the migration is run inside it when it has not been applied yet.
// Run: npm run db:test:games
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
    await tx.unsafe("set local lock_timeout = '3s'");
    const [{ applied }] = await tx`select to_regclass('public.game_stars') is not null as applied`;
    if (!applied) await tx.unsafe(readFileSync(new URL("../migrations/20261225000004_game_stars.sql", import.meta.url), "utf8"));

    // A real progress row, changed only inside this transaction.
    const [{ user_id: id, xp: start }] = await tx`select user_id, xp from public.player_progress limit 1`;
    const award = async (level, stars) => (await tx`select public.award_game(${id}, 'test-game', ${level}, ${stars}) as r`)[0].r;

    let r = await award("one", 1);
    check("first pass with 1 star pays 15", r.awarded === 15, r);
    r = await award("one", 1);
    check("the same stars pay nothing", r.awarded === 0, r);
    r = await award("one", 3);
    check("two more stars pay 10", r.awarded === 10, r);
    r = await award("one", 2);
    check("fewer stars pay nothing", r.awarded === 0, r);
    r = await award("two", 3);
    check("3 stars first time pays 25", r.awarded === 25, r);
    check("XP is added up", r.xp === start + 50, r);
    const [{ stars }] = await tx`select stars from public.game_stars where user_id = ${id} and level_id = 'one'`;
    check("the best stars are kept", stars === 3, stars);
    const [{ ok }] = await tx`select has_function_privilege('authenticated', 'public.award_game(uuid,text,text,int)', 'execute') as ok`;
    check("students cannot call the award themselves", ok === false);
    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) failures.push(String(e));
}
await sql.end();
console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) console.log(failures.join("\n"));
process.exit(failures.length ? 1 : 0);
