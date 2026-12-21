import { CalendarClock, Mail, Moon, Pause, Play, Sun } from "lucide-react";
import { setEmailsEnabled, setRemindersEnabled } from "@/app/admin/actions";
import { AdminPage } from "@/components/admin/gate";
import { ExamDateForm, TemplateForm } from "@/components/admin/forms";
import {
  NotificationPreview,
  sample,
} from "@/components/admin/notification-preview";
import { SendNowForm } from "@/components/admin/send-now-form";
import { Button } from "@/components/ui/button";
import { adminDb } from "@/lib/admin/auth";
import { phonePushReady } from "@/lib/push/fcm";

const SLOTS = [
  {
    key: "morning",
    title: "Afternoon",
    time: "2:00 pm",
    icon: Sun,
    kinds: [
      {
        kind: "morning_goal",
        label: "Students who set a target",
        when: "The usual morning message.",
      },
      {
        kind: "morning_plain",
        label: "Students without a target",
        when: "Used when a student has no target set.",
      },
      {
        kind: "morning_countdown",
        label: "Exam countdown",
        when: "Replaces the above within 60 days of the exam date: weekly, then daily in the last 14 days. Needs the exam date below.",
      },
    ],
  },
  {
    key: "evening",
    title: "Evening",
    time: "6:00 pm",
    icon: Moon,
    kinds: [
      {
        kind: "evening_streak",
        label: "Streak at risk",
        when: "Students who haven't practised today and have a streak of 2+ days.",
      },
      {
        kind: "evening_nudge",
        label: "Have you practised?",
        when: "Everyone else who hasn't practised today. Students who already practised get nothing.",
      },
    ],
  },
] as const;

export default function AdminNotificationsPage() {
  return (
    <AdminPage>
      <Notifications />
    </AdminPage>
  );
}

function nextRun(now: Date) {
  // 14:00 and 18:00 Lagos are 13:00 and 17:00 UTC.
  for (const h of [13, 17]) {
    const t = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h),
    );
    if (t > now) return { at: t, label: h === 13 ? "Afternoon" : "Evening" };
  }
  return {
    at: new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + 1,
        13,
      ),
    ),
    label: "Afternoon",
  };
}

async function Notifications() {
  const db = adminDb();
  const [templates, log, settings, audience, emailSettings, apps] = await Promise.all([
    db
      .from("reminder_templates")
      .select("id, kind, title, body, active")
      .order("created_at"),
    db
      .from("reminder_log")
      .select("at, slot, devices, sent, skipped, removed, failed")
      .order("at", { ascending: false })
      .limit(12),
    db
      .from("app_settings")
      .select("exam_date, reminders_enabled")
      .eq("id", 1)
      .single(),
    db.rpc("reminder_audience"),
    // Its own read, so this page still loads before the email database change is applied.
    db.from("app_settings").select("emails_enabled").eq("id", 1).single(),
    db.rpc("app_audience"),
  ]);
  const emailsOn = emailSettings.data?.emails_enabled !== false;
  const people = (audience.data ?? []) as {
    user_id: string;
    full_name: string;
    practised_today: boolean;
  }[];
  // Phones with the app can be sent to by hand, once Firebase is set up on the server.
  const phones = phonePushReady() ? ((apps.data ?? []) as typeof people) : [];
  const students = [
    ...new Map(
      [...people, ...phones].map((p) => [
        p.user_id,
        {
          user_id: p.user_id,
          name: p.full_name,
          practisedToday: p.practised_today,
        },
      ]),
    ).values(),
  ];
  const devices = people.length;
  const webStudents = new Set(people.map((p) => p.user_id)).size;
  const enabled = settings.data?.reminders_enabled !== false;
  const lastAuto = log.data?.find((r) => r.slot !== "manual");
  const next = nextRun(new Date());
  const when = new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold">Notifications</h1>

      <section
        className="game-card flex flex-wrap items-center gap-4 p-4"
        aria-labelledby="auto-t"
      >
        <span
          className={
            enabled
              ? "grid size-12 place-items-center rounded-2xl bg-success-soft text-success"
              : "grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground"
          }
        >
          <CalendarClock className="size-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="auto-t" className="text-lg font-semibold">
            Automatic reminders are {enabled ? "on" : "paused"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {enabled
              ? `Next: ${next.label.toLowerCase()} at ${when.format(next.at)}. `
              : "Nothing is sent until you resume. "}
            {lastAuto
              ? `Last run: ${when.format(new Date(lastAuto.at))}, sent to ${lastAuto.sent}.`
              : "Nothing has run yet. Automatic sending starts once the reminder function is deployed."}
          </p>
          <p className="text-sm text-muted-foreground">
            {webStudents}{" "}
            {webStudents === 1 ? "student has" : "students have"} reminders
            on, across {devices} {devices === 1 ? "browser" : "browsers"}. It runs
            by itself at 2 pm and 6 pm. At 2 pm, a streak of 2+ days gets "10 hours left" instead of these.
          </p>
        </div>
        <form action={setRemindersEnabled}>
          <input
            type="hidden"
            name="enabled"
            value={enabled ? "false" : "true"}
          />
          <Button type="submit" variant="outline" size="lg">
            {enabled ? <Pause aria-hidden /> : <Play aria-hidden />}
            {enabled ? "Pause" : "Resume"}
          </Button>
        </form>
      </section>

      <section className="game-card flex flex-wrap items-center gap-4 p-4" aria-labelledby="email-t">
        <span className={emailsOn ? "grid size-12 place-items-center rounded-2xl bg-success-soft text-success" : "grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground"}>
          <Mail className="size-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="email-t" className="text-lg font-semibold">Practice emails are {emailsOn ? "on" : "paused"}</h2>
          <p className="text-sm text-muted-foreground">
            One email at 5 pm to students with an email address who haven&apos;t practised that day, at most one every 3 days each. Phone sign-ins get none. Account emails (sign-up, password, payment) are not affected.
          </p>
        </div>
        <form action={setEmailsEnabled}>
          <input type="hidden" name="enabled" value={emailsOn ? "false" : "true"} />
          <Button type="submit" variant="outline" size="lg">
            {emailsOn ? <Pause aria-hidden /> : <Play aria-hidden />}
            {emailsOn ? "Pause" : "Resume"}
          </Button>
        </form>
      </section>

      <section className="game-card p-4" aria-labelledby="now-t">
        <h2 id="now-t" className="text-lg font-semibold">
          Send a notification now
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">
          An announcement, or a nudge to one student. Goes out straight away.
        </p>
        <SendNowForm students={students} devices={devices + phones.length} />
      </section>

      <section aria-labelledby="daily-t" className="game-card p-4">
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-lg font-semibold">
            <span id="daily-t">Edit the daily messages</span>
          </summary>
          <div className="mt-2">
            <p className="text-sm text-muted-foreground">
              One message per student per run. Use {"{name}"}, {"{target}"},{" "}
              {"{streak}"} and {"{days}"} to fill in their details.
            </p>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {SLOTS.map(({ key, title, time, icon: Icon, kinds }) => (
              <div key={key} className="game-card p-4">
                <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
                  <Icon className="size-5 text-gold-ink" aria-hidden /> {title}{" "}
                  · {time}
                </h3>
                <div className="mt-3 space-y-4">
                  {kinds.map(({ kind, label, when: description }) => {
                    const list =
                      templates.data?.filter((t) => t.kind === kind) ?? [];
                    const live = list.find((t) => t.active) ?? list[0];
                    return (
                      <div key={kind}>
                        <p className="font-semibold">{label}</p>
                        <p className="mb-2 text-sm text-muted-foreground">
                          {description}
                        </p>
                        {live ? (
                          <NotificationPreview
                            title={sample(live.title)}
                            body={sample(live.body)}
                          />
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            No message yet.
                          </p>
                        )}
                        <details className="mt-2">
                          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">
                            Edit messages ({list.length})
                          </summary>
                          <div className="mt-2 space-y-3">
                            {list.map((t) => (
                              <TemplateForm
                                key={t.id}
                                kind={kind}
                                template={t}
                              />
                            ))}
                            <TemplateForm kind={kind} />
                          </div>
                        </details>
                      </div>
                    );
                  })}
                </div>
                {key === "morning" ? (
                  <div className="mt-4 border-t-2 pt-3">
                    <ExamDateForm date={settings.data?.exam_date ?? null} />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </details>
      </section>

      <section className="game-card p-4" aria-labelledby="hist-t">
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-lg font-semibold">
            <span id="hist-t">What was sent</span>
          </summary>
          {log.data?.length ? (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1.5 pr-3 font-medium">When</th>
                    <th className="pr-3 font-medium">Type</th>
                    <th className="pr-3 font-medium">Sent</th>
                    <th className="pr-3 font-medium">Not needed</th>
                    <th className="pr-3 font-medium">Removed</th>
                    <th className="font-medium">Failed</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {log.data.map((r) => (
                    <tr key={r.at}>
                      <td className="py-1.5 pr-3">
                        {when.format(new Date(r.at))}
                      </td>
                      <td className="pr-3 capitalize">{r.slot}</td>
                      <td className="pr-3 font-semibold">{r.sent}</td>
                      <td className="pr-3">{r.skipped}</td>
                      <td className="pr-3">{r.removed}</td>
                      <td>{r.failed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-muted-foreground">
                &ldquo;Not needed&rdquo; means nothing was due for that student,
                for example they had already practised. &ldquo;Removed&rdquo;
                means that device uninstalled the app or blocked notifications.
              </p>
            </div>
          ) : (
            <p className="mt-1 text-muted-foreground">
              Nothing has been sent yet.
            </p>
          )}
        </details>
      </section>
    </div>
  );
}
