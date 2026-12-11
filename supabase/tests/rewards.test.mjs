// Tests for invite rewards. Runs against the real database inside one transaction that is always rolled back;
// the migration is run inside it when it has not been applied yet.
// Run: npm run db:test:rewards
import { readFileSync } from "node:fs";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
const migration = (name) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), "utf8");

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed++;
  else failures.push(`${name}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
}
class Rollback extends Error {}

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b1";
const G = "00000000-0000-4000-8000-0000000000c1";
const D = "00000000-0000-4000-8000-0000000000d1";

try {
  await sql.begin(async (tx) => {
    await tx.unsafe("set local lock_timeout = '3s'");
    const [{ applied }] = await tx`select to_regprocedure('public.my_rewards()') is not null as applied`;
    if (!applied) await tx.unsafe(migration("20261211000002_invite_rewards.sql"));

    const as = async (role, uid) => {
      await tx.unsafe("reset role");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify(uid ? { sub: uid, role } : {})}, true)`;
      await tx.unsafe(`set local role ${role}`);
    };
    const fails = async (fn) => {
      await tx`savepoint s`;
      try {
        await fn();
        await tx`release savepoint s`;
        return null;
      } catch (e) {
        await tx`rollback to savepoint s`;
        return e.message;
      }
    };
    await tx.unsafe("reset role");
    await tx`insert into auth.users (id, aud, role, email, is_anonymous) values
      (${A}, 'authenticated', 'authenticated', 'rw-a@example.test', false),
      (${B}, 'authenticated', 'authenticated', 'rw-b@example.test', false),
      (${G}, 'authenticated', 'authenticated', null, true),
      (${D}, 'authenticated', 'authenticated', 'rw-d@example.test', false)`;
    await tx`update public.profiles set display_name = 'Amaka Obi' where id = ${A}`;
    await tx`update public.profiles set display_name = 'Chidi Eze' where id = ${B}`;

    // Codes
    await as("authenticated", A);
    const [{ r: first }] = await tx`select public.my_rewards() as r`;
    check("a student gets a six character code", /^[A-Z2-9]{6}$/.test(first.code), first.code);
    check("a new student has no points", first.points === 0 && first.friends.length === 0);
    const [{ r: again }] = await tx`select public.my_rewards() as r`;
    check("the code stays the same", again.code === first.code);
    await as("authenticated", G);
    check("a guest cannot use rewards", (await fails(() => tx`select public.my_rewards()`)) !== null);
    await as("anon");
    check("a visitor cannot use rewards", (await fails(() => tx`select public.my_rewards()`)) !== null);
    const [{ n: owner }] = await tx`select public.referral_owner(${first.code.toLowerCase()}) as n`;
    check("the sign-up form can name the inviter", owner === "Amaka", owner);

    // Attribution
    await tx.unsafe("reset role");
    await tx`update auth.users set raw_user_meta_data = jsonb_build_object('referral_code', ${first.code}::text) where id = ${B}`;
    const [pb] = await tx`select invited_by from public.profiles where id = ${B}`;
    check("a friend's code makes the student the inviter", pb.invited_by === A, pb);
    await tx`update auth.users set raw_user_meta_data = jsonb_build_object('referral_code', ${first.code}::text) where id = ${A}`;
    const [pa] = await tx`select invited_by from public.profiles where id = ${A}`;
    check("nobody can invite themselves", pa.invited_by === null);

    // First finished round
    const round = async (user) => {
      const [s] = await tx`insert into public.practice_sessions (user_id, mode, config, feedback, question_count)
        values (${user}, 'quick_five', '{}'::jsonb, 'instant', 5) returning id`;
      await tx`update public.practice_sessions set status = 'submitted', answered_count = 5, submitted_at = now() where id = ${s.id}`;
    };
    const points = async (uid) => (await tx`select coalesce(sum(points), 0)::int as p from public.reward_points where user_id = ${uid}`)[0].p;
    await round(B);
    check("the friend's first round pays the inviter 10", (await points(A)) === 10, await points(A));
    check("and gives the friend 50", (await points(B)) === 50, await points(B));
    await round(B);
    check("a second round pays nothing more", (await points(A)) === 10 && (await points(B)) === 50);

    // Payment
    await tx`insert into public.payments (user_id, amount_kobo) values (${B}, 150000)`;
    check("a payment pays the inviter 200", (await points(A)) === 210, await points(A));
    await tx`insert into public.payments (user_id, amount_kobo) values (${B}, 150000)`;
    check("paying again pays nothing more", (await points(A)) === 210);

    // The inviter's page
    await as("authenticated", A);
    const [{ r: page }] = await tx`select public.my_rewards() as r`;
    check("the page shows the friend as subscribed with 210", page.friends.length === 1 && page.friends[0].status === "subscribed" && page.friends[0].points === 210 && page.friends[0].name === "Chidi", page.friends);
    const [{ r: bPage }] = await tx`select public.my_rewards() as r` .then(async () => { await as("authenticated", B); return tx`select public.my_rewards() as r`; });
    check("the friend sees the joining bonus", bPage.joined_bonus === true && bPage.points === 50, bPage);

    // Redeeming
    await as("authenticated", A);
    check("not enough points is refused", (await fails(() => tx`select public.redeem_points('airtime', 'mtn', '08031234567', 1)`)) !== null);
    await tx.unsafe("reset role");
    await tx`insert into public.reward_points (user_id, points, reason, friend_id) values (${A}, 800, 'friend_practised', ${D})`;
    await as("authenticated", A);
    check("a bad phone number is refused", (await fails(() => tx`select public.redeem_points('airtime', 'mtn', '12345', 1)`)) !== null);
    check("a bad network is refused", (await fails(() => tx`select public.redeem_points('airtime', 'vodafone', '08031234567', 1)`)) !== null);
    const [{ id }] = await tx`select public.redeem_points('data', 'mtn', '+234 803 123 4567', 1) as id`;
    await tx.unsafe("reset role");
    check("1,000 points are taken", (await points(A)) === 10, await points(A));
    const [req] = await tx`select * from public.reward_redemptions where id = ${id}`;
    check("the request is N500, pending, with the number tidied", req.naira === 500 && req.status === "pending" && req.phone === "08031234567", req);
    check("a student cannot read the tables directly", await (async () => { await as("authenticated", A); const e = await fails(() => tx`select * from public.reward_points`); await tx.unsafe("reset role"); return e !== null; })());

    // Admin
    await as("service_role");
    const [{ p: pageData }] = await tx`select public.admin_rewards_page() as p`;
    check("the admin sees the pending request", pageData.pending.some((x) => x.id === id && x.naira === 500), pageData.pending);
    const [{ ok: rejected }] = await tx`select public.admin_resolve_redemption(${id}, 'rejected', 'wrong number') as ok`;
    check("a rejected request gives the points back", rejected === true && (await (async () => { await tx.unsafe("reset role"); return points(A); })()) === 1010);
    await as("service_role");
    const [{ ok: twice }] = await tx`select public.admin_resolve_redemption(${id}, 'paid') as ok`;
    check("a request can only be settled once", twice === false);
    const [{ id: id2 }] = await (async () => { await as("authenticated", A); return tx`select public.redeem_points('airtime', 'glo', '07031234567', 1) as id`; })();
    await as("service_role");
    const [{ ok: paid }] = await tx`select public.admin_resolve_redemption(${id2}, 'paid') as ok`;
    check("marking paid works", paid === true);
    await tx.unsafe("reset role");
    check("paid keeps the points spent", (await points(A)) === 10);

    throw new Rollback();
  });
} catch (e) {
  if (!(e instanceof Rollback)) {
    console.error(e);
    process.exitCode = 1;
  }
}
await sql.end();
console.log(`${passed} checks passed`);
if (failures.length) {
  console.log(`FAILED:\n- ${failures.join("\n- ")}`);
  process.exitCode = 1;
}
