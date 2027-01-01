import { AdminCard, Headline } from "@/components/admin/card";
import { AdminPage } from "@/components/admin/gate";
import { LoadFailed, PageHead } from "@/components/admin/page-head";
import { Th } from "@/components/admin/period-nav";
import { adminRpc } from "@/lib/admin/data";
import { pickWindow } from "@/lib/admin/pick-window";
import { inWindow, windowArgs, type WindowParams } from "@/lib/admin/window";

interface Compared {
  students: number;
  answered: number;
  days: number;
}
interface Shorts {
  users: number;
  activeStudents: number;
  answered: number;
  allAnswered: number;
  visits: number;
  perVisit: number | null;
  shortVisits: number;
  returned: number;
  byFeature: { feature: string; answered: number }[];
  groups: { shorts: boolean; students: number; answered: number; days: number }[];
  compared: { before?: Compared; now?: Compared };
  launchedAt: string | null;
  shares: number;
  linkOpens: number;
  linkSignups: number;
  premiumShown: number;
  premiumTapped: number;
}

const LABEL: Record<string, string> = { shorts: "Shorts", quick_five: "Quick Five", subject: "Subject practice", topics: "All topics", timed: "Timed practice", mock: "Mock exam", plan: "Study plan" };
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const day = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "Africa/Lagos" });

export default function AdminShortsPage({ searchParams }: { searchParams: WindowParams }) {
  return (
    <AdminPage>
      <Data searchParams={searchParams} />
    </AdminPage>
  );
}

function Rows({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="mt-2 w-full text-sm">
      <thead className="border-b text-left text-muted-foreground">
        <tr>
          {head.map((h, i) => (
            <Th key={h} right={i > 0}>
              {h}
            </Th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map(([label, ...cells]) => (
          <tr key={label}>
            <th scope="row" className="px-3 py-2 text-left font-semibold">
              {label}
            </th>
            {cells.map((c, i) => (
              <td key={i} className="px-3 py-2 text-right tabular-nums">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

async function Data({ searchParams }: { searchParams: WindowParams }) {
  const w = await pickWindow(searchParams, "7d");
  const result = await adminRpc<Shorts>("admin_shorts", windowArgs(w));
  const header = <PageHead title="Shorts" question="Are students using it, and do they practise more?" at={result?.at ?? null} section="usage" path="/admin/usage/shorts" window={w} />;
  if (!result) {
    return (
      <div className="space-y-5">
        {header}
        <LoadFailed what="the numbers" />
      </div>
    );
  }
  const d = result.data;
  const tiles: [string, string | number, string][] = [
    ["Students using Shorts", d.users, `${pct(d.users, d.activeStudents)}% of students who practised`],
    ["Questions answered", d.answered, `${pct(d.answered, d.allAnswered)}% of all questions`],
    ["Typical questions per visit", d.perVisit ?? "–", `${d.visits} visits`],
    ["Used it on another day", d.returned, `${pct(d.returned, d.users)}% of its users`],
  ];
  const most = Math.max(1, ...d.byFeature.map((f) => f.answered));
  const { before, now } = d.compared;

  return (
    <div className="space-y-5">
      {header}
      {before && now ? (
        <Headline
          title={now.answered > before.answered ? "Students are answering more than before Shorts." : "Students are not answering more than before Shorts yet."}
          text={`Questions per active student: ${before.answered} in the week before it started, ${now.answered} in the last 7 days. Other things change too, so read it as a sign, not proof.`}
        />
      ) : null}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, n, sub]) => (
          <div key={label} className="game-card p-4">
            <p className="text-sm font-semibold text-muted-foreground">{label}</p>
            <p className="font-display text-3xl font-semibold tabular-nums">{n}</p>
            <p className="text-xs text-muted-foreground">{sub}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <AdminCard title="Did students practise more?" sub={d.launchedAt ? `Shorts was first used on ${day.format(new Date(d.launchedAt))}. This box does not follow the dates above.` : "Nobody has used Shorts yet."}>
          {before && now ? (
            <Rows
              head={["Per active student", "Week before", "Last 7 days"]}
              rows={[
                ["Questions answered", before.answered, now.answered],
                ["Days practised", before.days, now.days],
                ["Students practising", before.students, now.students],
              ]}
            />
          ) : null}
          {d.groups.length ? (
            <Rows head={[`Students, ${inWindow(w)}`, "How many", "Questions each", "Days each"]} rows={d.groups.map((g) => [g.shorts ? "Use Shorts" : "Do not", g.students, g.answered, g.days])} />
          ) : null}
        </AdminCard>
        <AdminCard title="Where questions are answered" sub={`Members, ${inWindow(w)}.`}>
          <ul className="mt-3 space-y-2">
            {d.byFeature.map((f) => (
              <li key={f.feature} className="grid grid-cols-[8rem_1fr_3.5rem] items-center gap-2 text-sm font-semibold">
                <span>{LABEL[f.feature] ?? f.feature}</span>
                <span aria-hidden className="h-3 rounded-full bg-muted">
                  <span className={`block h-3 rounded-full ${f.feature === "shorts" ? "bg-primary" : "bg-primary/40"}`} style={{ width: `${Math.max(3, (f.answered / most) * 100)}%` }} />
                </span>
                <span className="text-right tabular-nums">{f.answered}</span>
              </li>
            ))}
          </ul>
        </AdminCard>
        <AdminCard title="Sharing" sub={`${inWindow(w)[0].toUpperCase()}${inWindow(w).slice(1)}.`}>
          <Rows
            head={["", "Count"]}
            rows={[
              ["Questions shared (new links)", d.shares],
              ["People who opened a link", d.linkOpens],
              ["Of those, signed up", d.linkSignups],
            ]}
          />
        </AdminCard>
        <AdminCard title="Premium card and leaving" sub={`${inWindow(w)[0].toUpperCase()}${inWindow(w).slice(1)}.`}>
          <Rows
            head={["", "Count"]}
            rows={[
              ["Students shown the card", d.premiumShown],
              ["Tapped Get Premium", d.premiumTapped],
              ["Visits that ended before 5 questions", d.shortVisits],
            ]}
          />
        </AdminCard>
      </div>
    </div>
  );
}
