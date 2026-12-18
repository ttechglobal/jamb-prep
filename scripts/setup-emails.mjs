// Schedules the daily practice email: 17:00 Lagos (16:00 UTC). Safe to re-run:
//   npm run emails:setup -- https://your-site.example
// The database calls POST <site>/api/cron/emails with the shared secret. The site must have the same
// CRON_SECRET, RESEND_API_KEY, RESEND_FROM and SITE_URL set in its environment.
import postgres from "postgres";

const site = (process.argv[2] ?? process.env.SITE_URL ?? "").replace(/\/+$/, "");
if (!/^https:\/\/[^/\s]+$/.test(site)) {
  console.error("Give the live site address, like: npm run emails:setup -- https://jambprep.example.com");
  process.exit(1);
}
for (const k of ["SUPABASE_DB_URL", "CRON_SECRET"]) {
  if (!process.env[k]) {
    console.error(`${k} is missing from .env.local`);
    process.exit(1);
  }
}

// Nothing is scheduled unless the site answers with this secret. check=1 sends nothing.
const probe = await fetch(`${site}/api/cron/emails?check=1`, { method: "POST", headers: { "x-cron-secret": process.env.CRON_SECRET } });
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
  await sql`delete from vault.secrets where name = 'emails_cron_secret'`;
  await sql`select vault.create_secret(${process.env.CRON_SECRET}, 'emails_cron_secret')`;

  const name = "practice-email";
  await sql`select cron.unschedule(jobid) from cron.job where jobname = ${name}`;
  const command = `select net.http_post(url := '${site}/api/cron/emails', headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'emails_cron_secret'), 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 60000)`;
  await sql`select cron.schedule(${name}, '0 16 * * *', ${command})`;
  console.log(`Scheduled: 17:00 Lagos every day, calling ${site}/api/cron/emails`);
} finally {
  await sql.end();
}
