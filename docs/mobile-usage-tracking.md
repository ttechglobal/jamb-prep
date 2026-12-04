# Mobile app usage tracking: brief for the app chat

Status 2026-12-01: `app_sync` is written in `supabase/migrations/20261201000004_mobile_app_usage.sql` and tested
with `npm run db:test:usage`. It works once that migration is applied to the live database (`npm run db:push`).
Admin shows the numbers under **Mobile app**.

## What is true today
- Events are queued and uploaded in School mode only (`school_sync`). Student mode records nothing.
- `app_opened` is defined in `lib/data/event_queue.dart` but never queued.
- No screen views are recorded in either mode.

## Server function for Student mode
`app_sync(p_install_id uuid, p_events jsonb, p_app_version text, p_platform text)` returns `{accepted: n}`.
Error: `bad_batch` (not an array, or more than 100 events).

- `p_install_id`: a random UUID made on first launch and kept on the device.
- `p_platform`: `android` or `windows`.
- Call it with the normal Supabase client. If a student is signed in, the server reads who from the session.
  Never send a name, phone number or email.
- Event shape is the same as the school queue: `{id, at, kind, subject, mode, props}`.

## Events
| kind | subject / mode | props |
|---|---|---|
| `app_opened` | | `{}`. On cold start, and on return after 30 minutes or more away |
| `screen_view` | | `{screen}`. At most once per screen per app open |
| `session_started` | subject, mode | `{total}` |
| `session_completed` | subject, mode | `{total, answered, correct, duration_sec}` (`per_topic` may stay) |
| `session_abandoned` | subject, mode | `{total, answered}` |
| `game_completed` | | `{game, level, stars}` |
| `pack_downloaded` / `pack_failed` | subject | `{version}` / `{version, error}` |
| `subscribe_tapped` | | `{}`. Student mode only |

## Screen names
Use these fixed names, never the raw route (no ids):
`welcome`, `signin`, `account`, `onboarding`, `home`, `path`, `practice`, `setup_quick`, `setup_subject`,
`setup_timed`, `setup_mock`, `session`, `results`, `review`, `read`, `read_subject`, `lesson`, `games`, `game`,
`leaderboard`, `history`, `downloads`, `settings`, `profile`, `premium`, `study`, `levels`, `reminders`.
A screen not listed gets a short snake_case name.

## What to change in the app
1. Queue events in Student mode too (`sessionEngineProvider` passes `events` only for school today).
2. In `SyncService`, Student mode flushes the queue with `app_sync`. School mode keeps `school_sync`.
3. Queue `app_opened` in both modes.
4. Record `screen_view` from one place, a router observer, in both modes.
5. Upload on launch, when the app goes to the background, and every 15 minutes while open. Not per event.
6. Delete events only after a successful call. Until the migration is applied the call fails: keep the queue,
   stay silent, and cap it at 2,000 events (drop the oldest).
7. Tracking must never block or slow the student, and works offline.

School mode: the same migration makes `school_sync` accept `screen_view`.

The server drops badly formed rows and unknown kinds (the rest of the batch is kept), and stops storing for one
install past 3,000 events a day.
