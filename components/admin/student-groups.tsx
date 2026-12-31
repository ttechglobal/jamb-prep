"use client";

import { ChevronDown } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Drawer } from "@/components/admin/drawer";
import { UserPanelBody } from "@/components/admin/user-panel";
import type { UserRow } from "@/components/admin/users-view";
import { Button, buttonVariants } from "@/components/ui/button";
import { accountLabel, isPhoneEmail } from "@/lib/auth/phone";
import { cn } from "@/lib/utils";

export interface Activity {
  id: string;
  /** Days with at least one answer, and answers in all. */
  days: number;
  answered: number;
  /** The Lagos day of the latest answer. */
  last: string | null;
  tapped: boolean;
  paid: boolean;
}

type Student = UserRow & Activity;

const FIRST = 10;

const GROUPS = [
  {
    key: "once",
    name: "Tried once, gone quiet",
    rule: "Practised on one day only, 2 or more days ago.",
    message: "Hi [name], you started practising on JAMB Prep. Five questions take two minutes. Try one today: [link]",
    has: (s: Student, ago: number) => s.days === 1 && ago >= 2,
  },
  {
    key: "quiet",
    name: "Came back, now quiet",
    rule: "Practised on two days or more, nothing in 3 days.",
    message: "Hi [name], you were doing well on JAMB Prep. Your next round is waiting: [link]",
    has: (s: Student, ago: number) => s.days >= 2 && ago >= 3,
  },
  {
    key: "never",
    name: "Never answered",
    rule: "Signed up but no question answered.",
    message: "Hi [name], your JAMB Prep account is ready. Start with a Quick Five: [link]",
    has: (s: Student) => s.days === 0,
  },
  {
    key: "new",
    name: "Just started",
    rule: "Practised for the first time today or yesterday.",
    message: "Welcome to JAMB Prep, [name]. Do one Quick Five today and again tomorrow: [link]",
    has: (s: Student, ago: number) => s.days === 1 && ago < 2,
  },
  {
    key: "active",
    name: "Active",
    rule: "Came back, and practised in the last 3 days.",
    message: "Well done [name], keep it going. Invite a friend to practise with you: [link]",
    has: (s: Student, ago: number) => s.days >= 2 && ago < 3,
  },
] as const;

const UPGRADE = "Hi [name], you looked at JAMB Prep Premium. Do you have any question about it? [link]";

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
const when = (ago: number) => (ago <= 0 ? "today" : ago === 1 ? "yesterday" : `${ago} days ago`);

// Which students have had a chat opened for them, kept on this device so nobody is messaged twice by mistake.
const KEY = "jp:admin:messaged";
const CHANGED = "jp:admin:messaged-changed";
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}
function stored() {
  try {
    return localStorage.getItem(KEY) ?? "{}";
  } catch {
    return "{}";
  }
}
function remember(id: string, day: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(stored()), [id]: day }));
    window.dispatchEvent(new Event(CHANGED));
  } catch {
    // Private mode: the note is only a convenience.
  }
}

/** Members grouped by what they need to hear, with a message ready to send on WhatsApp. */
export function StudentGroups({ users, activity, today }: { users: UserRow[]; activity: Activity[]; today: string }) {
  const done = new Map(activity.map((a) => [a.id, a]));
  const students = users.flatMap((u) => {
    const a = done.get(u.id);
    return a ? [{ ...u, ...a }] : [];
  });
  const ago = (s: Student) => (s.last ? dayNumber(today) - dayNumber(s.last) : 0);
  // The most recently seen first: they are the likeliest to answer.
  const order = (a: Student, b: Student) => (b.last ?? "").localeCompare(a.last ?? "") || b.joined.localeCompare(a.joined);
  const groups = GROUPS.map((g) => ({ ...g, students: students.filter((s) => g.has(s, ago(s))).sort(order) }));
  const wanted = students.filter((s) => s.tapped && !s.paid).sort(order);
  // The likeliest to pay come first, and the first group with anyone in it is open.
  const all = [
    ...(wanted.length ? [{ key: "wanted", name: "Wanted Premium, has not paid", rule: "Tapped Subscribe. Worth a personal message.", message: UPGRADE, students: wanted }] : []),
    ...groups,
  ];
  const [picked, setPicked] = useState<string | null>(() => all.find((g) => g.students.length)?.key ?? null);
  const group = all.find((g) => g.key === picked);

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6" role="group" aria-label="Groups of students">
        {all.map((g) => (
          <button
            key={g.key}
            type="button"
            aria-expanded={g.key === picked}
            onClick={() => setPicked(g.key === picked ? null : g.key)}
            className="game-card p-3 text-left aria-expanded:border-primary aria-expanded:bg-secondary"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="font-display text-3xl font-semibold leading-none">{g.students.length}</span>
              <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", g.key === picked && "rotate-180")} aria-hidden />
            </span>
            <span className="mt-1 block text-sm font-bold leading-tight">{g.name}</span>
          </button>
        ))}
      </div>

      {group ? (
        <GroupList key={group.key} title={`${group.name} (${group.students.length})`} rule={group.rule} start={group.message} students={group.students} today={today} ago={ago} onClose={() => setPicked(null)} />
      ) : null}
    </>
  );
}

function GroupList({ title, rule, start, students, today, ago, onClose }: { title: string; rule: string; start: string; students: Student[]; today: string; ago: (s: Student) => number; onClose: () => void }) {
  const [message, setMessage] = useState<string>(start);
  const [all, setAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const messaged = JSON.parse(useSyncExternalStore(subscribe, stored, () => "{}")) as Record<string, string>;
  const open = students.find((s) => s.id === openId);

  /** Opens the chat or the email with the message filled in. Nothing is sent until the admin sends it. */
  function write(s: Student) {
    // A message written from a computer running the app locally must still carry the live address.
    const site = window.location.hostname === "localhost" ? "https://jambprep.examprepa1.online" : window.location.origin;
    const text = message.replaceAll("[name]", s.name?.split(" ")[0] ?? "there").replaceAll("[link]", site);
    const url = isPhoneEmail(s.email!)
      ? `https://wa.me/${s.email!.split("@")[0]}?text=${encodeURIComponent(text)}`
      : `mailto:${s.email}?subject=${encodeURIComponent("JAMB Prep")}&body=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    remember(s.id, today);
  }

  return (
    <section className="game-card overflow-x-auto p-4" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Button variant="ghost" size="lg" onClick={onClose}>
          Hide
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{rule}</p>
      <label className="mt-3 block rounded-xl bg-muted p-3">
        <span className="text-xs font-bold uppercase text-muted-foreground">Ready message (you can change it)</span>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border-2 bg-background p-2 text-sm" />
      </label>
      {students.length ? (
        <ul className="mt-2 divide-y">
          {students.slice(0, all ? undefined : FIRST).map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
              <div className="min-w-0 flex-1 basis-52">
                <button type="button" onClick={() => setOpenId(s.id)} className="text-left font-semibold text-primary underline-offset-2 hover:underline">
                  {s.name ?? "No name"}
                </button>
                <p className="text-xs text-muted-foreground">{s.email ? accountLabel(s.email) : "No contact"}</p>
              </div>
              <p className="text-sm">
                {s.days === 0 ? "Not practised yet" : `Practised ${when(ago(s))}`}
                <span className="text-muted-foreground"> · {s.answered} {s.answered === 1 ? "question" : "questions"}</span>
              </p>
              <div className="flex items-center gap-2">
                {messaged[s.id] ? <span className="text-xs font-semibold text-muted-foreground">messaged {when(dayNumber(today) - dayNumber(messaged[s.id]))}</span> : null}
                {s.email ? (
                  <button type="button" onClick={() => write(s)} className={cn(buttonVariants({ size: "lg", variant: messaged[s.id] ? "outline" : "default" }))}>
                    {isPhoneEmail(s.email) ? "WhatsApp" : "Email"}
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Nobody here.</p>
      )}
      {students.length > FIRST ? (
        <Button variant="ghost" size="lg" className="mt-1" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${students.length}`}
        </Button>
      ) : null}

      {open ? (
        <Drawer title={open.name ?? "Student"} onClose={() => setOpenId(null)}>
          <UserPanelBody id={open.id} onPremiumChange={() => {}} />
        </Drawer>
      ) : null}
    </section>
  );
}
