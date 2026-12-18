# Email setup

JAMB Prep sends email through [Resend](https://resend.com). Everything below is switched on by settings, not code. Until
they are set, the app keeps working: sign-up and reset emails fall back to Supabase's own, and practice emails don't go out.

## What gets sent

| Email | Who gets it | Sent from |
| --- | --- | --- |
| Sign-up confirmation, email change | A student with a real email, when Supabase asks to confirm one | Supabase auth hook → `/api/auth/email-hook` |
| Password reset | Email accounts | `/forgot-password` (works with just the Resend keys); the hook handles any Supabase-sent ones |
| Welcome | A new student with a real email, once, when they finish setup | `/api/email/welcome` |
| Ambassador password reset | An ambassador who asks at `/ambassador/forgot` (link works once, for an hour) | `ambassadorForgot` |
| Ambassador welcome | A new ambassador | Ambassador sign-up |
| Premium confirmed | A student you upgrade in Admin → Students | `grantPremium` |
| Practice ("time to practise") | Students with an email who haven't practised today, at most one every 3 days, none after 30 days away | `/api/cron/emails`, 17:00 Lagos |

**Phone sign-ins never get email.** Their address is a stand-in that can't receive mail. They use Password help in the admin area instead.

The practice email has an unsubscribe link and a one-tap unsubscribe header (`/unsubscribe`). Account emails have none, because they aren't marketing.
Pause the practice email any time from Admin → Notifications.

## Steps

1. **Resend:** add and verify your sending domain (DNS records). Create an API key.
2. **Environment variables** (`.env.local` and your host):
   - `RESEND_API_KEY` — the key
   - `RESEND_FROM` — e.g. `JAMB Prep <no-reply@yourdomain.com>` (must be on the verified domain)
   - `SITE_URL` — the live address, e.g. `https://jambprep.com`
   - `EMAIL_SECRET` — any long random string; signs unsubscribe links (falls back to `CRON_SECRET`)
   - `EMAIL_DAILY_CAP` — optional, default 100. Resend's free plan allows 100 emails a day and 3,000 a month, so raise it only on a paid plan.
3. **Database:** `npm run db:push` (adds `20261218000001` to `20261218000003`).
4. **Supabase hook** (only needed for Supabase-sent emails: sign-up confirmation): Authentication → Hooks → Send Email → HTTPS,
   URL `https://<site>/api/auth/email-hook`. Copy the signing secret it shows into `SEND_EMAIL_HOOK_SECRET`. Also add
   `https://<site>/reset-password` and `https://<site>/onboarding` to Authentication → URL Configuration → Redirect URLs.
   Test by registering with a real email you own.
5. **Schedule the practice email:** `npm run emails:setup -- https://<site>` (needs `SUPABASE_DB_URL` and `CRON_SECRET`).
   Check first with `curl -X POST -H "x-cron-secret: $CRON_SECRET" "https://<site>/api/cron/emails?check=1"`: it counts who would get one and sends nothing.

## Worth knowing

- With email confirmation **off** in Supabase, addresses are not checked, so a mistyped one gets the welcome and practice emails. The unsubscribe link handles that, and the welcome email is the only one sent before a student practises.
- Tests for signing, templates and escaping: `npm run email:test`.
