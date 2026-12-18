// Says which email settings are present in .env.local and, if the database is reachable, whether the email changes are applied.
// It prints names and yes/no only, never a value. Run: npm run email:check
import postgres from "postgres";

const need = [
  ["RESEND_API_KEY", "Resend key"],
  ["RESEND_FROM", "sender address on your verified domain"],
  ["SITE_URL", "live site address (logo and links in emails)"],
  ["CRON_SECRET", "lets the daily schedule call the site"],
  ["SEND_EMAIL_HOOK_SECRET", "signing secret from Supabase's Send Email hook"],
  ["SUPABASE_SECRET_KEY", "server key"],
];
let missing = 0;
for (const [key, what] of need) {
  const ok = !!process.env[key];
  if (!ok) missing++;
  console.log(`${ok ? "ok     " : "MISSING"}  ${key}  (${what})`);
}
console.log(`${process.env.EMAIL_SECRET ? "ok     " : "note   "}  EMAIL_SECRET  (signs unsubscribe links; falls back to CRON_SECRET)`);
if (process.env.RESEND_FROM && !/<?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/.test(process.env.RESEND_FROM)) console.log("WARN     RESEND_FROM doesn't look like an email address");
if (process.env.SITE_URL && !/^https:\/\//.test(process.env.SITE_URL)) console.log("WARN     SITE_URL should start with https:// on the live site");

if (process.env.SUPABASE_DB_URL) {
  const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false });
  try {
    const tables = ["password_reset_requests", "email_optouts", "email_log", "ambassador_password_resets"];
    const rows = await sql`select table_name from information_schema.tables where table_schema = 'public' and table_name = any(${tables})`;
    const have = new Set(rows.map((r) => r.table_name));
    for (const t of tables) {
      if (!have.has(t)) missing++;
      console.log(`${have.has(t) ? "ok     " : "MISSING"}  table ${t}${have.has(t) ? "" : "  (run npm run db:push)"}`);
    }
    const jobs = await sql`select jobname from cron.job where jobname = 'practice-email'`.catch(() => []);
    console.log(`${jobs.length ? "ok     " : "MISSING"}  daily practice-email schedule${jobs.length ? "" : "  (run npm run emails:setup -- https://your-site)"}`);
    if (!jobs.length) missing++;
  } catch {
    console.log("skipped  database check (couldn't connect with SUPABASE_DB_URL)");
  } finally {
    await sql.end();
  }
} else console.log("skipped  database check (SUPABASE_DB_URL not set)");

console.log(missing ? `\n${missing} thing(s) to fix.` : "\nAll set. Now do the live tests in docs/email-checklist.md.");
