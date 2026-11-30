"use client";

import { BookOpenCheck, Check, ChevronDown, ChevronRight, Clock, Play, Settings, Star, Target, Trophy, Zap } from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { LevelBar, StreakPill, SubjectIcon, XpPill } from "@/components/game/game-ui";
import { StudyArt, TABS } from "@/components/layout/bottom-nav";
import { StarPips } from "@/components/path/path-node";
import { defaultMinutes, isExamPace, paceText, timerOptions } from "@/lib/path/timer";
import { Button } from "@/components/ui/button";
import type { PathUnit } from "@/lib/path/types";
import { cn } from "@/lib/utils";

/** Redesign mock: Home is the path. Built from the real components with sample data. Not part of the product. */

const unit = (n: number, name: string, stars: 0 | 1 | 2 | 3): PathUnit => ({
  id: `u${n}`,
  slug: `u${n}`,
  name,
  theme: null,
  themeOrder: null,
  questionCount: 120,
  askedRank: n,
  syllabusRank: n,
  stars,
  answers: stars ? 30 : 0,
  days: stars,
  rounds: stars ? 3 : 0,
  percent: stars ? [0, 55, 74, 92][stars] : null,
  revisit: false,
});

type Order = "asked" | "syllabus";
const LISTS: Record<Order, { title: string; units: PathUnit[] }> = {
  asked: {
    title: "Most asked topics",
    units: [unit(1, "Concord", 3), unit(2, "Tenses", 2), unit(3, "Synonyms and antonyms", 0), unit(4, "Comprehension", 0), unit(5, "Sentence structure", 0)],
  },
  syllabus: {
    title: "Grammar and usage",
    units: [unit(1, "Parts of speech", 3), unit(2, "Concord", 2), unit(3, "Tenses", 0), unit(4, "Sentence structure", 0), unit(5, "Punctuation", 0)],
  },
};
const WIGGLE = [0, 52, 0, -52, 0];
const stateOf = (u: PathUnit, i: number) => (i === 2 ? "next" : u.stars >= 3 ? "solid" : u.stars > 0 ? "progress" : "open");

const LOOK = {
  solid: "bg-gold border-gold-edge text-gold-ink",
  progress: "bg-brand-bright border-primary-edge text-white",
  next: "bg-violet border-[#4C1D95] text-white shadow-[0_0_0_8px_#DDD6FE] size-[5.5rem]",
  open: "bg-muted border-[#CBD5CE] text-muted-foreground",
} as const;

function NodeFace({ state, number }: { state: keyof typeof LOOK; number: number }) {
  return (
    <span className={cn("grid size-[4.5rem] place-items-center rounded-full border-b-[6px] font-display text-2xl font-semibold", LOOK[state])}>
      {state === "solid" ? (
        <Star className="size-8 fill-current" aria-hidden />
      ) : state === "progress" ? (
        <Check className="size-8" strokeWidth={3.4} aria-hidden />
      ) : state === "next" ? (
        <Play className="ml-0.5 size-8 fill-current" aria-hidden />
      ) : (
        number
      )}
    </span>
  );
}

const StartTag = () => (
  <span className="absolute -top-3 z-10 rounded-xl bg-gold px-3 py-0.5 font-display text-sm font-semibold text-gold-ink shadow-[0_3px_0_0_var(--gold-edge)]">START</span>
);

/** The phone layout of a path node. The real PathNode switches on screen width, and these frames sit on a wide page. */
function MobileNode({ unit: u, number, state, offset }: { unit: PathUnit; number: number; state: keyof typeof LOOK; offset: number }) {
  return (
    <li className="flex justify-center">
      <div style={{ transform: `translateX(${offset}px)` }} className="flex w-44 flex-col items-center">
        <span className="relative mt-3 flex flex-col items-center">
          {state === "next" ? <StartTag /> : null}
          <span className="mt-3">
            <NodeFace state={state} number={number} />
          </span>
        </span>
        {u.stars > 0 ? <StarPips count={u.stars} className="mt-1.5" /> : null}
        <span className={cn("mt-1 text-center font-display text-sm font-semibold leading-tight", state === "open" && "text-muted-foreground")}>{u.name}</span>
      </div>
    </li>
  );
}

function DesktopNode({ unit: u, number, state, offset }: { unit: PathUnit; number: number; state: keyof typeof LOOK; offset: number }) {
  return (
    <li className="flex">
      <div style={{ transform: `translateX(${offset + 56}px)` }} className="flex items-center gap-4">
        <span className="relative flex flex-col items-center">
          {state === "next" ? <StartTag /> : null}
          <span className="mt-3">
            <NodeFace state={state} number={number} />
          </span>
        </span>
        <span className="flex flex-col">
          {u.stars > 0 ? <StarPips count={u.stars} /> : null}
          <span className={cn("font-display text-base font-semibold leading-tight", state === "open" && "text-muted-foreground")}>{u.name}</span>
          {u.percent !== null ? <span className="text-xs font-medium text-muted-foreground">{u.percent}%</span> : null}
        </span>
      </div>
    </li>
  );
}

/** A small two-way switch: mostly asked first, or syllabus order. */
function OrderToggle({ order, onChange, className }: { order: Order; onChange: (o: Order) => void; className?: string }) {
  return (
    <div role="group" aria-label="Order" className={cn("inline-grid grid-cols-2 rounded-xl bg-muted p-0.5", className)}>
      {(
        [
          ["asked", "Most asked"],
          ["syllabus", "Syllabus"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={order === value}
          onClick={() => onChange(value)}
          className={cn("rounded-[0.6rem] px-3 py-1.5 font-display text-sm font-semibold transition", order === value ? "bg-card shadow-[0_2px_0_0_var(--border)]" : "text-muted-foreground")}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Phone({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <figure className="flex flex-col items-center gap-3">
      <div className="relative h-[800px] w-[390px] overflow-hidden rounded-[2.5rem] border-[6px] border-[#1F2937] bg-background">{children}</div>
      <figcaption className="font-display text-sm font-semibold text-muted-foreground">{label}</figcaption>
    </figure>
  );
}

function Screen({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <figure className="flex w-full max-w-[1120px] flex-col items-center gap-3">
      <div className="relative h-[700px] w-full overflow-hidden rounded-2xl border-[6px] border-[#1F2937] bg-background">{children}</div>
      <figcaption className="font-display text-sm font-semibold text-muted-foreground">{label}</figcaption>
    </figure>
  );
}

const Avatar = () => (
  <span className="ml-1 grid size-10 place-items-center rounded-full border-2 border-b-4 border-primary bg-secondary font-display font-semibold text-secondary-foreground">T</span>
);

/** The phone header: logo on the left, streak and XP on the right, as in the app today. */
function TopBar() {
  return (
    <header className="flex h-15 shrink-0 items-center gap-2 border-b-2 bg-background px-4">
      <Logo href="#" />
      <div className="ml-auto flex items-center gap-1.5">
        <StreakPill days={4} />
        <XpPill xp={1240} />
        <Avatar />
      </div>
    </header>
  );
}

function SubjectButton({ open }: { open?: boolean }) {
  return (
    <button
      type="button"
      className={cn("flex h-10 items-center gap-2 rounded-2xl border-2 border-b-4 bg-card pr-2.5 pl-1.5 font-display font-semibold", open && "border-violet bg-violet-soft text-[#4C1D95]")}
    >
      <SubjectIcon id="english" className="size-7 rounded-lg" iconClassName="size-4" />
      English
      <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
    </button>
  );
}

const Solid = () => <p className="text-sm font-semibold text-white/90">1 of 5 solid</p>;

const renamed = TABS.map((t) => (t.label === "Path" ? { ...t, label: "Path" } : t));
const TAB_LIST = [...renamed.filter((t) => t.label === "Path"), ...renamed.filter((t) => t.label !== "Path")];

function Nav({ active }: { active: "Path" | "Practice" }) {
  return (
    <nav className="absolute inset-x-0 bottom-0 z-20 border-t-2 bg-background/95 pb-3">
      <ul className="grid grid-cols-5 gap-1 px-2 pt-1.5">
        {TAB_LIST.map(({ label, Art }) => {
          const on = label === active;
          return (
            <li key={label} className={cn("flex flex-col items-center gap-0.5 rounded-2xl px-1 pt-1.5 pb-1 font-display text-[0.7rem] font-semibold leading-none", on ? "bg-secondary text-secondary-foreground" : "text-muted-foreground")}>
              <span className={cn("block size-9", on ? "-translate-y-0.5 scale-110" : "opacity-75 saturate-50")}>
                <Art />
              </span>
              {label}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Trail({ dim, menuOpen }: { dim?: boolean; menuOpen?: boolean }) {
  const [order, setOrder] = useState<Order>("asked");
  const list = LISTS[order];
  return (
    <div className={cn("flex h-full flex-col", dim && "opacity-40")}>
      <TopBar />
      <div className="flex-1 overflow-hidden px-4 pb-28">
        <div className="mt-3 flex items-center justify-between">
          <SubjectButton open={menuOpen} />
          <OrderToggle order={order} onChange={setOrder} />
        </div>
        <section className="mt-3 flex items-center gap-3 rounded-3xl border-b-[6px] border-[#4C1D95] bg-violet px-4 py-3.5 text-white">
          <div className="flex-1">
            <p className="font-display text-xs font-semibold tracking-wide text-white/80">SECTION 1</p>
            <h2 className="font-display text-xl leading-tight font-semibold">{list.title}</h2>
          </div>
          <Solid />
        </section>
        <ol className="relative mt-3 flex flex-col gap-3 py-1">
          <span aria-hidden className="absolute inset-y-6 left-1/2 -translate-x-1/2 border-l-4 border-dotted border-[#CBD5CE]" />
          {list.units.map((u, i) => (
            <MobileNode key={u.id} unit={u} number={i + 1} state={stateOf(u, i)} offset={WIGGLE[i]} />
          ))}
        </ol>
      </div>
      <Nav active="Path" />
    </div>
  );
}

function Sheet() {
  const [count, setCount] = useState(10);
  const [timer, setTimer] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const options = timerOptions(count);
  const minutes = picked !== null && options.includes(picked) ? picked : defaultMinutes(count);
  return (
    <>
      <Trail dim />
      <div className="absolute inset-0 z-30 bg-black/45" />
      <div className="absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-card p-5 pb-7">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-border" />
        <div className="flex items-center gap-3.5">
          <span className="grid size-16 shrink-0 place-items-center rounded-full border-b-[6px] border-[#4C1D95] bg-violet text-white">
            <Play className="ml-0.5 size-8 fill-current" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-display text-xs font-semibold tracking-wide text-violet">TOPIC 3</p>
            <h3 className="font-display text-2xl leading-tight font-semibold">Synonyms and antonyms</h3>
            <StarPips count={0} className="mt-1" />
          </div>
        </div>

        <p className="mt-5 text-xs font-semibold tracking-wide text-muted-foreground">QUESTIONS</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {[5, 10, 20].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setCount(n)}
              className={cn("min-h-12 rounded-xl border-2 font-display text-lg font-semibold", count === n ? "border-primary bg-secondary text-primary" : "text-muted-foreground")}
            >
              {n}
            </button>
          ))}
        </div>

        <button type="button" onClick={() => setTimer(!timer)} className="mt-4 flex w-full items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left">
          <span className="grid size-9 place-items-center rounded-lg bg-flame-soft text-flame">
            <Clock className="size-5" strokeWidth={2.4} aria-hidden />
          </span>
          <span className="flex-1">
            <span className="block font-display font-semibold">Timer</span>
            <span className="block text-xs text-muted-foreground">{timer ? `${minutes} minutes for all ${count} questions` : "Off"}</span>
          </span>
          <span className={cn("relative h-7 w-12 rounded-full transition", timer ? "bg-primary" : "bg-border")}>
            <span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition-all", timer ? "left-[1.35rem]" : "left-0.5")} />
          </span>
        </button>
        {timer ? (
          <div role="group" aria-label="Minutes" className="mt-2 flex gap-2">
            {options.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPicked(m)}
                className={cn("min-h-11 flex-1 rounded-xl border-2 font-display font-semibold", minutes === m ? "border-primary bg-secondary text-primary" : "text-muted-foreground")}
              >
                {m}
                <span className="text-xs font-medium"> min</span>
              </button>
            ))}
          </div>
        ) : null}
        {timer ? (
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {paceText(minutes, count)}
            {isExamPace(minutes, count) ? ". About the pace of the real exam" : ""}
          </p>
        ) : null}

        <Button variant="gold" size="xl" className="mt-5 w-full">
          <Play className="fill-current" aria-hidden />
          Practise {count} questions
        </Button>
      </div>
    </>
  );
}

const SUBJECT_ROWS = [
  ["english", "English", "1 of 5 solid"],
  ["mathematics", "Maths", "3 of 13 solid"],
  ["physics", "Physics", "Soon"],
  ["chemistry", "Chemistry", "Soon"],
];

function SubjectMenu() {
  return (
    <>
      <Trail dim menuOpen />
      <div className="absolute inset-0 z-30 bg-black/30" />
      <div className="absolute inset-x-3 top-[7.6rem] z-40 rounded-3xl border-2 bg-card p-2">
        {SUBJECT_ROWS.map(([id, name, note], i) => (
          <div key={id} className={cn("flex items-center gap-3 rounded-2xl p-2.5 font-display font-semibold", i === 0 && "bg-violet-soft text-[#4C1D95]")}>
            <SubjectIcon id={id} className="size-10 rounded-xl" />
            <span className="flex-1">{name}</span>
            <span className="text-xs font-bold text-muted-foreground">{note}</span>
            {i === 0 ? <Check className="size-5" strokeWidth={3} aria-hidden /> : null}
          </div>
        ))}
      </div>
    </>
  );
}

function ProgressCard() {
  return (
    <section className="game-card p-4">
      <div className="-mx-2 px-2 py-1">
        <LevelBar xp={1240} />
      </div>
      <div className="-mx-2 mt-2 flex min-h-12 items-center gap-2 px-2">
        <Target className="size-5 shrink-0 text-primary" aria-hidden />
        <p className="min-w-0 flex-1 text-sm font-medium text-muted-foreground">Your desired JAMB score</p>
        <p className="shrink-0 font-display text-xl font-semibold leading-none">
          280<span className="text-sm font-medium text-muted-foreground"> / 400</span>
        </p>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </div>
    </section>
  );
}

function Row({ icon: Icon, tint, title, note }: { icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; tint: string; title: string; note: string }) {
  return (
    <div className="game-card flex items-center gap-3.5 p-4">
      <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", tint)}>
        <Icon className="size-6" strokeWidth={2.4} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-semibold leading-tight">{title}</span>
        <span className="block text-sm text-muted-foreground">{note}</span>
      </span>
      <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
    </div>
  );
}

function QuickFive({ cols }: { cols: string }) {
  return (
    <section className="rounded-3xl border-b-[6px] border-primary-edge bg-primary p-5 text-primary-foreground">
      <div className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gold text-gold-ink">
          <Zap className="size-6 fill-gold text-gold-edge" strokeWidth={2.2} aria-hidden />
        </span>
        <div>
          <h2 className="font-display text-3xl leading-tight font-semibold">Quick Five</h2>
          <p className="text-[0.95rem] text-primary-foreground/85">Five questions. Pick a subject.</p>
        </div>
      </div>
      <div className={cn("mt-4 grid gap-2.5", cols)}>
        {SUBJECT_ROWS.map(([id, n]) => (
          <Button key={id} variant="white" size="lg" className="h-13 justify-start gap-2 px-2.5">
            <SubjectIcon id={id} className="size-8 rounded-lg" iconClassName="size-4" />
            {n}
          </Button>
        ))}
      </div>
    </section>
  );
}

const MODES = (
  <>
    <Row icon={Trophy} tint="bg-violet-soft text-violet" title="Mock exam" note="Full UTME CBT, 2 hours" />
    <Row icon={BookOpenCheck} tint="bg-sky-soft text-sky" title="Subject practice" note="Pick a subject and topic" />
    <Row icon={Clock} tint="bg-flame-soft text-flame" title="Timed practice" note="Beat the clock" />
  </>
);

function PracticeTab() {
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-15 shrink-0 items-center border-b-2 px-4">
        <h1 className="font-display text-2xl font-semibold">Practice</h1>
        <div className="ml-auto flex items-center gap-1.5">
          <StreakPill days={4} />
          <XpPill xp={1240} />
        </div>
      </header>
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 pt-4 pb-28">
        <ProgressCard />
        <QuickFive cols="grid-cols-2" />
        {MODES}
      </div>
      <Nav active="Practice" />
    </div>
  );
}

const SIDE_ITEMS = [
  ...TAB_LIST.filter((t) => t.label === "Path" || t.label === "Practice"),
  ...TAB_LIST.filter((t) => t.label === "Read"),
  { label: "Study", Art: StudyArt },
  ...TAB_LIST.filter((t) => t.label === "Games"),
  ...TAB_LIST.filter((t) => t.label === "Ranks").map((t) => ({ ...t, label: "Leaderboard" })),
];

/** The desktop frame: the left sidebar the app uses now, and a slim top bar with streak and XP. */
function DesktopShell({ active, children }: { active: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full">
      <aside className="flex w-64 shrink-0 flex-col border-r-2 bg-background">
        <div className="px-5 pt-5 pb-4">
          <Logo href="#" />
        </div>
        <nav className="flex-1 px-3">
          <ul className="flex flex-col gap-1">
            {SIDE_ITEMS.map(({ label, Art }) => {
              const on = label === active;
              return (
                <li key={label} className={cn("flex min-h-12 items-center gap-3 rounded-2xl px-3 font-display text-base font-semibold", on ? "bg-secondary text-secondary-foreground" : "text-muted-foreground")}>
                  <span className={cn("block size-8 shrink-0", !on && "opacity-80 saturate-75")}>
                    <Art />
                  </span>
                  {label}
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex flex-col gap-3 border-t-2 p-4">
          <LevelBar xp={1240} />
          <span className="flex min-h-10 items-center gap-2 px-2 text-sm font-semibold text-muted-foreground">
            <Settings className="size-4" aria-hidden /> Profile and settings
          </span>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-15 shrink-0 items-center justify-end gap-1.5 px-6">
          <StreakPill days={4} />
          <XpPill xp={1240} />
          <Avatar />
        </header>
        {children}
      </div>
    </div>
  );
}

function DesktopHome() {
  const [order, setOrder] = useState<Order>("asked");
  const list = LISTS[order];
  return (
    <DesktopShell active="Path">
      <div className="mx-auto grid w-full max-w-3xl flex-1 grid-cols-[minmax(0,1fr)_16rem] gap-8 overflow-hidden px-6 pt-1">
        <div>
          <div className="flex items-center justify-between">
            <SubjectButton />
            <OrderToggle order={order} onChange={setOrder} />
          </div>
          <div className="mt-3 flex items-center gap-3 rounded-3xl border-b-[6px] border-[#4C1D95] bg-violet px-4 py-3.5 text-white">
            <div className="flex-1">
              <p className="font-display text-xs font-semibold tracking-wide text-white/80">SECTION 1</p>
              <h2 className="font-display text-xl leading-tight font-semibold">{list.title}</h2>
            </div>
            <Solid />
          </div>
          <ol className="relative mt-3 flex flex-col gap-4 py-1 pl-6">
            <span aria-hidden className="absolute inset-y-6 left-[7.25rem] border-l-4 border-dotted border-[#CBD5CE]" />
            {list.units.map((u, i) => (
              <DesktopNode key={u.id} unit={u} number={i + 1} state={stateOf(u, i)} offset={WIGGLE[i]} />
            ))}
          </ol>
        </div>

        <aside className="pt-14">
          <section className="game-card border-violet/40 bg-violet-soft/40 p-4">
            <p className="font-display text-xs font-semibold tracking-wide text-violet">NEXT UP</p>
            <p className="mt-0.5 font-display text-xl leading-tight font-semibold">{list.units[2].name}</p>
            <Button variant="gold" size="xl" className="mt-3 w-full">
              <Play className="fill-current" aria-hidden />
              Start
            </Button>
          </section>
        </aside>
      </div>
    </DesktopShell>
  );
}

function DesktopPractice() {
  return (
    <DesktopShell active="Practice">
      <div className="mx-auto grid w-full max-w-4xl flex-1 grid-cols-[minmax(0,1fr)_18rem] gap-6 overflow-hidden px-6 pt-1">
        <div className="flex flex-col gap-4">
          <QuickFive cols="grid-cols-4" />
          <div className="grid grid-cols-3 gap-3">
            {[
              [Trophy, "bg-violet-soft text-violet", "Mock exam", "Full UTME CBT"],
              [BookOpenCheck, "bg-sky-soft text-sky", "Subject practice", "Pick a topic"],
              [Clock, "bg-flame-soft text-flame", "Timed practice", "Beat the clock"],
            ].map(([Icon, tint, t, d]) => {
              const I = Icon as React.ComponentType<{ className?: string; strokeWidth?: number }>;
              return (
                <div key={t as string} className="game-card flex min-h-30 flex-col p-4">
                  <span className={cn("grid size-10 place-items-center rounded-xl", tint as string)}>
                    <I className="size-5" strokeWidth={2.4} />
                  </span>
                  <span className="mt-auto pt-3 font-display text-[1.05rem] font-semibold leading-tight">{t as string}</span>
                  <span className="text-xs text-muted-foreground">{d as string}</span>
                </div>
              );
            })}
          </div>
        </div>
        <aside>
          <ProgressCard />
        </aside>
      </div>
    </DesktopShell>
  );
}

export default function HomeMock() {
  return (
    <div className="min-h-screen bg-muted px-6 py-10">
      <h1 className="mb-1 text-center text-3xl font-semibold">New Home: the path first</h1>
      <p className="mb-8 text-center text-muted-foreground">Built from the real path nodes, buttons and bars, with sample data.</p>
      <div className="flex flex-wrap justify-center gap-10">
        <Phone label="1. Home (Path)">
          <Trail />
        </Phone>
        <Phone label="2. Tap a topic">
          <Sheet />
        </Phone>
        <Phone label="3. Switch subject">
          <SubjectMenu />
        </Phone>
        <Phone label="4. Practice tab">
          <PracticeTab />
        </Phone>
      </div>
      <div className="mt-14 flex flex-col items-center gap-10">
        <Screen label="Desktop: Path">
          <DesktopHome />
        </Screen>
        <Screen label="Desktop: Practice">
          <DesktopPractice />
        </Screen>
      </div>
    </div>
  );
}
