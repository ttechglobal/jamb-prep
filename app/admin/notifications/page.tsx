import { AdminPage } from "@/components/admin/gate";
import { PageHead } from "@/components/admin/page-head";
import { SendNowForm } from "@/components/admin/send-now-form";
import { adminDb } from "@/lib/admin/auth";
import { phonePushReady } from "@/lib/push/fcm";

export default function AdminNotificationsPage() {
  return (
    <AdminPage>
      <SendNow />
    </AdminPage>
  );
}

/** The 2pm run is still called morning in the log, from when it went out at 7am. */
const SLOT: Record<string, string> = { manual: "Sent by hand", morning: "2 pm reminder", evening: "6 pm reminder" };

async function SendNow() {
  const db = adminDb();
  const [log, audience, apps] = await Promise.all([
    db.from("reminder_log").select("at, slot, devices, sent, skipped, removed, failed").order("at", { ascending: false }).limit(12),
    db.rpc("reminder_audience"),
    db.rpc("app_audience"),
  ]);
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
      <PageHead title="Messages" question="What do students need to hear today?" section="messages" path="/admin/notifications" />

      <section className="game-card p-4" aria-labelledby="now-t">
        <h2 id="now-t" className="text-lg font-semibold">
          Send a notification now
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">
          An announcement, or a nudge to one student. Goes out straight away.
        </p>
        <SendNowForm students={students} devices={devices + phones.length} />
      </section>

      <section className="game-card p-4" aria-labelledby="hist-t">
          <h2 id="hist-t" className="text-lg font-semibold">What was sent</h2>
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
                      <td className="pr-3">{SLOT[r.slot] ?? r.slot}</td>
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
      </section>
    </div>
  );
}
