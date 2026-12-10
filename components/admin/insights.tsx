import { Th } from "@/components/admin/period-nav";

/** The Overview's product questions: what stands out, what is used, and who comes back. Rules in ../jambprep-design/admin. */

export interface Feature {
  feature: string;
  people: number;
  /** The period before. Null when it was not being counted yet. */
  before: number | null;
  started: number;
  finished: number;
  /** Rounds left before the first answer. */
  unanswered: number;
}

export interface Cohort {
  /** The Monday of the joining week. */
  week: string;
  joined: number;
  practised: number;
  back: number;
  week2: number;
  back_open: boolean;
  week2_open: boolean;
}

export interface Install {
  /** When counting began. Null before the first one arrives. */
  since: string | null;
  offered: number;
  tapped: number;
  installed: number;
  asked: number;
  turned_on: number;
  compare: { installed: number; installed_back: number; other: number; other_back: number };
}

export interface Insights {
  active: number;
  active_before: number;
  features: Feature[];
  cohorts: Cohort[];
  reminders: { on: number; on_back: number; off: number; off_back: number };
  sources: { joined: number; referred: number; top: { name: string; joined: number } | null };
  /** Missing until the database change is applied. */
  install?: Install;
  /** Finished Quick Five rounds by number right, 0 to 5. */
  scores: number[];
}

const LABEL: Record<string, string> = {
  quick_five: "Quick Five",
  topics: "All topics",
  subject: "Subject Practice",
  timed: "Timed Practice",
  mock: "Mock Exam",
  plan: "Study plan",
  lessons: "Lessons (Read)",
  games: "Games",
  novel: "JAMB novel",
  quiz: "Community quiz",
  ranks: "Ranks",
  progress: "My progress",
};

/** Below this many students or rounds, a percentage says too little to be a finding. */
const ENOUGH = 10;
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

function findings({ features, reminders, sources, scores, install }: Insights, days: number) {
  const out: { title: string; text: string }[] = [];
  const c = install?.compare;
  if (c && c.installed >= ENOUGH && c.other >= ENOUGH) {
    out.push({
      title: `Installed: ${pct(c.installed_back, c.installed)}% come back, others ${pct(c.other_back, c.other)}%`,
      text: `${c.installed} members installed and ${c.other} did not. Keen students may be the ones who install.`,
    });
  }
  const members = reminders.on + reminders.off;
  const back = reminders.on_back + reminders.off_back;
  if (members >= ENOUGH) {
    out.push({
      title: `${pct(back, members)}% come back`,
      text: `${back} of ${members} members practised again after their first day.`,
    });
  }
  if (reminders.on >= ENOUGH && reminders.off >= ENOUGH) {
    out.push({
      title: `Reminders: ${pct(reminders.on_back, reminders.on)}% against ${pct(reminders.off_back, reminders.off)}%`,
      text: `Members who came back, with reminders on (${reminders.on}) and without (${reminders.off}). Keen students may be the ones who turn them on.`,
    });
  }
  const top = [...features].sort((a, b) => b.people - a.people);
  if (top.length > 1 && top[0].people >= ENOUGH) {
    out.push({
      title: `${LABEL[top[0].feature] ?? top[0].feature} is the app`,
      text: `${top[0].people} people in ${days} days. Next is ${LABEL[top[1].feature] ?? top[1].feature} with ${top[1].people}.`,
    });
  }
  const quick = features.find((f) => f.feature === "quick_five");
  if (quick && quick.started >= ENOUGH) {
    out.push({
      title: `${pct(quick.unanswered, quick.started)}% never start`,
      text: `${quick.unanswered} of ${quick.started} Quick Five rounds were left before the first answer.`,
    });
  }
  const finished = scores.reduce((n, s) => n + s, 0);
  if (finished >= ENOUGH) {
    const low = scores[0] + scores[1] + scores[2];
    out.push({ title: `${pct(low, finished)}% score 2 of 5 or less`, text: `${low} of ${finished} finished Quick Five rounds.` });
  }
  const lessons = features.find((f) => f.feature === "lessons");
  if (lessons && lessons.started >= ENOUGH) {
    out.push({
      title: `${pct(lessons.finished, lessons.started)}% of lessons get finished`,
      text: `${lessons.finished} of ${lessons.started} opened lessons were read to the end, by ${lessons.people} people who opened one.`,
    });
  }
  if (sources.top && sources.joined >= ENOUGH) {
    out.push({
      title: `${pct(sources.top.joined, sources.joined)}% from one ambassador`,
      text: `${sources.top.name} brought ${sources.top.joined} of ${sources.joined} new members. ${sources.referred} came through any ambassador.`,
    });
  }
  return out;
}

export function StandsOut({ data, days }: { data: Insights; days: number }) {
  const items = findings(data, days);
  if (!items.length) return null;
  return (
    <section aria-labelledby="stands-t">
      <h2 id="stands-t" className="text-lg font-semibold">
        What stands out
      </h2>
      <p className="text-sm text-muted-foreground">Last {days} days. Coming back and reminders count every member so far.</p>
      <ul className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((f) => (
          <li key={f.title} className="game-card p-3">
            <p className="font-display text-xl font-semibold leading-tight">{f.title}</p>
            <p className="mt-1 text-sm leading-snug text-muted-foreground">{f.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Features({ rows, days }: { rows: Feature[]; days: number }) {
  const most = Math.max(1, ...rows.map((r) => r.people));
  return (
    <section className="game-card overflow-x-auto p-4" aria-labelledby="used-t">
      <h2 id="used-t" className="text-lg font-semibold">
        What students use
      </h2>
      <p className="text-sm text-muted-foreground">
        Last {days} days, guests included. &ldquo;–&rdquo; means it does not apply or was not counted yet. Ranks and My progress are counted from 9 December 2026,
        lesson opens from 5 December.
      </p>
      <table className="mt-2 w-full min-w-[36rem] text-sm">
        <thead className="border-b text-left text-muted-foreground">
          <tr>
            <Th>Part of the app</Th>
            <Th>People</Th>
            <Th right>{days} days before</Th>
            <Th right>Rounds or opens</Th>
            <Th right>Finished</Th>
            <Th right>Left before answering</Th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => {
            const rounds = r.feature !== "lessons" && r.started > 0;
            return (
              <tr key={r.feature}>
                <th scope="row" className="px-3 py-2 text-left font-semibold">
                  {LABEL[r.feature] ?? r.feature}
                </th>
                <td className="w-2/5 px-3 py-2">
                  <span className="flex items-center gap-2">
                    <span className="w-8 shrink-0 text-right font-display text-lg font-semibold">{r.people}</span>
                    <span className="h-3 flex-1 rounded-full bg-muted">
                      <span className="block h-3 rounded-full bg-primary" style={{ width: `${r.people ? Math.max(3, (r.people / most) * 100) : 0}%` }} />
                    </span>
                  </span>
                </td>
                <td className="px-3 py-2 text-right text-muted-foreground">{r.before ?? "–"}</td>
                <td className="px-3 py-2 text-right">{r.started || "–"}</td>
                <td className="px-3 py-2 text-right font-semibold">{r.started ? `${pct(r.finished, r.started)}%` : "–"}</td>
                <td className="px-3 py-2 text-right">{rounds ? `${pct(r.unanswered, r.started)}%` : "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

const weekOf = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY = 86_400_000;

/** `today` is the last day on the chart, as "2026-12-10". */
export function ComeBack({ cohorts, reminders, today }: { cohorts: Cohort[]; reminders: Insights["reminders"]; today: string }) {
  // A week with one or two people only adds noise.
  const rows = cohorts.filter((c) => c.joined >= 3);
  const cell = (n: number, of: number, open: boolean, started: boolean) => (
    <td className="px-3 py-2 text-right">
      {started ? (
        <>
          <span className="font-display text-lg font-semibold">{pct(n, of)}%</span>
          <span className="block text-xs text-muted-foreground">
            {n}
            {open ? " so far" : ""}
          </span>
        </>
      ) : (
        <span className="text-muted-foreground">too early</span>
      )}
    </td>
  );
  return (
    <section className="game-card overflow-x-auto p-4" aria-labelledby="back-t">
      <h2 id="back-t" className="text-lg font-semibold">
        Do new students come back?
      </h2>
      <p className="text-sm text-muted-foreground">Members by the week they joined, whatever period is picked above.</p>
      {rows.length ? (
        <table className="mt-2 w-full min-w-[30rem] text-sm">
          <thead className="border-b text-left text-muted-foreground">
            <tr>
              <Th>Joined week of</Th>
              <Th right>Joined</Th>
              <Th right>Answered 5 or more</Th>
              <Th right>Back within 7 days</Th>
              <Th right>Back in week 2</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((c) => (
              <tr key={c.week}>
                <th scope="row" className="px-3 py-2 text-left font-semibold">
                  {weekOf.format(new Date(c.week))}
                </th>
                <td className="px-3 py-2 text-right font-display text-lg font-semibold">{c.joined}</td>
                {cell(c.practised, c.joined, false, true)}
                {cell(c.back, c.joined, c.back_open, true)}
                {cell(c.week2, c.joined, c.week2_open, Date.parse(today) >= Date.parse(c.week) + 8 * DAY)}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Not enough members yet.</p>
      )}
      <p className="mt-3 border-t-2 pt-3 text-sm">
        <span className="font-semibold">Reminders on:</span> {reminders.on_back} of {reminders.on} came back.{" "}
        <span className="font-semibold">Off:</span> {reminders.off_back} of {reminders.off}.
      </p>
    </section>
  );
}

export function Scores({ scores, days }: { scores: number[]; days: number }) {
  const total = scores.reduce((n, s) => n + s, 0);
  const most = Math.max(1, ...scores);
  return (
    <section className="game-card p-4" aria-labelledby="scores-t">
      <h2 id="scores-t" className="text-lg font-semibold">
        Quick Five scores
      </h2>
      <p className="text-sm text-muted-foreground">
        {total} finished rounds in the last {days} days. Guessing alone averages a little over 1 of 5.
      </p>
      <ul className="mt-3 space-y-2">
        {scores.map((n, score) => (
          <li key={score} className="flex items-center gap-2 text-sm">
            <span className="w-14 shrink-0 font-medium">{score} of 5</span>
            <span className="h-3 flex-1 rounded-full bg-muted">
              <span className="block h-3 rounded-full bg-primary" style={{ width: `${(n / most) * 100}%` }} />
            </span>
            <span className="w-16 shrink-0 text-right text-muted-foreground">
              {n} · {pct(n, total)}%
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function InstallSteps({ data }: { data: Install }) {
  const since = data.since ? weekOf.format(new Date(data.since)) : null;
  const c = data.compare;
  const steps: [string, number][] = [
    ["Saw the install prompt", data.offered],
    ["Tapped Install", data.tapped],
    ["Installed or opened from the home screen", data.installed],
    ["Asked about reminders", data.asked],
    ["Turned reminders on", data.turned_on],
  ];
  return (
    <section className="game-card p-4" aria-labelledby="install-t">
      <h2 id="install-t" className="text-lg font-semibold">
        Install and reminders
      </h2>
      <p className="text-sm text-muted-foreground">
        {since ? `Members, counted since ${since}.` : "Counting starts now. Nothing has arrived yet."} An iPhone has no Install button to tap.
      </p>
      <ul className="mt-3 space-y-2">
        {steps.map(([label, n]) => (
          <li key={label} className="flex items-baseline gap-2 text-sm">
            <span className="font-medium">{label}</span>
            <span className="ml-auto font-display text-lg font-semibold leading-none">{n}</span>
          </li>
        ))}
      </ul>
      {c.installed + c.other > 0 ? (
        <p className="mt-3 border-t-2 pt-3 text-sm">
          <span className="font-semibold">Came back, installed:</span> {c.installed_back} of {c.installed}.{" "}
          <span className="font-semibold">Not installed:</span> {c.other_back} of {c.other}.
        </p>
      ) : null}
    </section>
  );
}
