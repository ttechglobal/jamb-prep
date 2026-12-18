# Email checklist

Tick each one. Every step has a way to check it. More detail on each: `docs/email-setup.md`.

Quick check of settings and database: `npm run email:check` (prints names and yes/no, never values).

## 1. Resend
- [ ] Sending domain added and shows **Verified** in Resend.
- [ ] API key created.

## 2. Settings (`.env.local` and your host, then restart/redeploy)
- [ ] `RESEND_API_KEY`
- [ ] `RESEND_FROM`, like `JAMB Prep <no-reply@yourdomain.com>` (on the verified domain)
- [ ] `SITE_URL`, like `https://yoursite.com`
- [ ] `CRON_SECRET` (the same one the push reminders use)
- [ ] `EMAIL_SECRET`, any long random string
- [ ] `SEND_EMAIL_HOOK_SECRET`, from step 4
- [ ] Optional `EMAIL_DAILY_CAP` (default 100; Resend free plan = 100 a day)

## 3. Database
- [ ] `npm run db:push` (the three `20261218…` migrations)
- [ ] Check: Admin → Password help opens without an error.

## 4. Supabase dashboard
- [ ] Authentication → Hooks → **Send Email** → HTTPS → `https://<site>/api/auth/email-hook`. Paste its secret into `SEND_EMAIL_HOOK_SECRET`.
- [ ] Authentication → URL Configuration → Redirect URLs: add `https://<site>/reset-password` and `https://<site>/onboarding`.

## 5. Schedule
- [ ] `npm run emails:setup -- https://<site>`
- [ ] Check (sends nothing): `curl -X POST -H "x-cron-secret: $CRON_SECRET" "https://<site>/api/cron/emails?check=1"` should answer `{"configured":true,"wouldSend":N}`.

## 6. Live tests (use an email address you own)
- [ ] **Admin → Emails:** type your address, press Send test on a few emails. They arrive (check spam), look right, and the logo shows.
- [ ] **Sign-up:** register a new student with your email. The confirmation email arrives, the button opens the app signed in.
- [ ] **Welcome:** finish setup as that student. The welcome email arrives once, not twice.
- [ ] **Student reset:** Forgot password with that email. The email arrives; the link opens "Choose a new password"; both fields must match; you can sign in with the new one.
- [ ] **Expired link:** open the same reset link again. It says the link has expired.
- [ ] **Phone reset:** Forgot password with a phone number, send the request. It shows in Admin → Password help; Create reset link; open it in a private window; set a password.
- [ ] **Ambassador:** create an ambassador account (welcome email arrives); sign out; Forgot password; reset; the sign-in page says "Password changed".
- [ ] **Premium:** upgrade your test student in Admin → Students. The Premium email arrives with the right end date.
- [ ] **Unsubscribe:** open the unsubscribe link in a practice email (Admin → Emails → Send test on a Practice email shows the layout; a real one comes from the daily run). The page asks first, and Unsubscribe confirms.

## 7. Before you leave it running
- [ ] Admin → Notifications shows **Practice emails are on** (pause it there any time).
- [ ] Resend dashboard → Emails: watch the first day for bounces or spam complaints.
