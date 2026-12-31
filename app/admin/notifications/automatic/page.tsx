import { CalendarClock, Mail, Moon, Pause, Play, Sun } from "lucide-react";
import { setEmailsEnabled, setRemindersEnabled } from "@/app/admin/actions";
import { ExamDateForm, TemplateForm } from "@/components/admin/forms";
import { AdminPage } from "@/components/admin/gate";
import { NotificationPreview, sample } from "@/components/admin/notification-preview";
import { PageHead } from "@/components/admin/page-head";
import { Button } from "@/components/ui/button";
import { adminDb } from "@/lib/admin/auth";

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
        when: "The usual 2 pm message.",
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

export default function AdminAutomaticPage() {
  return (
    <AdminPage>
      <Automatic />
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

async function Automatic() {
  const db = adminDb();
  const [templates, log, settings, audience, emailSettings] = await Promise.all([
    db.from("reminder_templates").select("id, kind, title, body, active").order("created_at"),
    db.from("reminder_log").select("at, sent").neq("slot", "manual").order("at", { ascending: false }).limit(1),
    db.from("app_settings").select("exam_date, reminders_enabled").eq("id", 1).single(),
    db.rpc("reminder_audience"),
    // Its own read, so this page still loads before the email database change is applied.
    db.from("app_settings").select("emails_enabled").eq("id", 1).single(),
  ]);
  const emailsOn = emailSettings.data?.emails_enabled !== false;
  const people = (audience.data ?? []) as { user_id: string }[];
  const devices = people.length;
  const webStudents = new Set(people.map((p) => p.user_id)).size;
  const enabled = settings.data?.reminders_enabled !== false;
  const lastAuto = log.data?.[0];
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
      <PageHead title="Messages" question="What goes out by itself, and is it running?" section="messages" path="/admin/notifications/automatic" />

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
            by itself at 2 pm and 6 pm. At 2 pm, a streak of 2+ days gets &ldquo;10 hours left&rdquo; instead of these.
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

      <section aria-labelledby="daily-t" className="game-card p-4">
          <h2 id="daily-t" className="text-lg font-semibold">The daily messages</h2>
          <div className="mb-3">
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
      </section>
    </div>
  );
}
