// Schedules the daily reminders: 14:00 and 18:00 Lagos (13:00 and 17:00 UTC). Safe to re-run:
//   npm run reminders:setup -- https://your-site.example
// The database calls POST <site>/api/cron/reminders with the shared secret. The site must have the same
// CRON_SECRET, and the push keys, set in its environment.
import postgres from "postgres";

const site = (process.argv[2] ?? process.env.SITE_URL ?? "").replace(/\/+$/, "");
if (!/^https:\/\/[^/\s]+$/.test(site)) {
  console.error("Give the live site address, like: npm run reminders:setup -- https://jambprep.example.com");
  process.exit(1);
}
for (const k of ["SUPABASE_DB_URL", "CRON_SECRET"]) {
  if (!process.env[k]) {
    console.error(`${k} is missing from .env.local`);
    process.exit(1);
  }
}

// Nothing is scheduled unless the site answers with this secret. check=1 sends nothing.
const probe = await fetch(`${site}/api/cron/reminders?slot=morning&check=1`, { method: "POST", headers: { "x-cron-secret": process.env.CRON_SECRET } });
if (!probe.ok) {
  console.error(`The site answered ${probe.status}. Deploy it first, and set the same CRON_SECRET there.`);
  process.exit(1);
}
console.log("Site answered:", await probe.text());

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false });
try {
  await sql`create extension if not exists pg_cron`;
  await sql`create extension if not exists pg_net`;

  // The jobs read the shared secret from Vault, so it never sits in a job definition.
  await sql`delete from vault.secrets where name = 'reminders_cron_secret'`;
  await sql`select vault.create_secret(${process.env.CRON_SECRET}, 'reminders_cron_secret')`;

  for (const [name, schedule, slot] of [
    ["reminders-morning", "0 13 * * *", "morning"],
    ["reminders-evening", "0 17 * * *", "evening"],
  ]) {
    await sql`select cron.unschedule(jobid) from cron.job where jobname = ${name}`;
    const command = `select net.http_post(url := '${site}/api/cron/reminders?slot=${slot}', headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret'), 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 30000)`;
    await sql`select cron.schedule(${name}, ${schedule}, ${command})`;
  }
  console.log(`Scheduled: 14:00 and 18:00 Lagos, calling ${site}/api/cron/reminders`);
} finally {
  await sql.end();
}
