"use client";

import { BookOpenCheck, ChevronDown, Clock, ChevronRight, Check, Play, Star, Trophy, Zap } from "lucide-react";
import { useState } from "react";
import { StreakPill, SubjectIcon, XpPill } from "@/components/game/game-ui";
import { TABS } from "@/components/layout/bottom-nav";
import { StarPips } from "@/components/path/path-node";
import { Button } from "@/components/ui/button";
import type { PathUnit } from "@/lib/path/types";
import { cn } from "@/lib/utils";

/** Redesign mock: Home is the path. Built from the real components with sample data. Not part of the product. */

const unit = (n: number, name: string, stars: 0 | 1 | 2 | 3, extra: Partial<PathUnit> = {}): PathUnit => ({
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
  ...extra,
});

const UNITS = [
  unit(1, "Concord", 3),
  unit(2, "Tenses", 2),
  unit(3, "Synonyms and antonyms", 0),
  unit(4, "Comprehension", 0),
  unit(5, "Sentence structure", 0),
];
const WIGGLE = [0, 52, 0, -52, 0];

/** The phone layout of PathNode, with no wide-screen classes, because these frames sit on a wide page. */
function MobileNode({ unit: u, number, state, offset }: { unit: PathUnit; number: number; state: "solid" | "progress" | "next" | "open"; offset: number }) {
  const look = {
    solid: "bg-gold border-gold-edge text-gold-ink",
    progress: "bg-brand-bright border-primary-edge text-white",
    next: "bg-violet border-[#4C1D95] text-white shadow-[0_0_0_8px_#DDD6FE] size-[5.5rem]",
    open: "bg-muted border-[#CBD5CE] text-muted-foreground",
  }[state];
  return (
    <li className="flex justify-center">
      <div style={{ transform: `translateX(${offset}px)` }} className="flex w-44 flex-col items-center">
        <span className="relative mt-3 flex flex-col items-center">
          {state === "next" ? (
            <span className="absolute -top-3 z-10 rounded-xl bg-gold px-3 py-0.5 font-display text-sm font-semibold text-gold-ink shadow-[0_3px_0_0_var(--gold-edge)]">START</span>
          ) : null}
          <span className={cn("mt-3 grid size-[4.5rem] place-items-center rounded-full border-b-[6px] font-display text-2xl font-semibold", look)}>
            {state === "solid" ? <Star className="size-8 fill-current" aria-hidden /> : state === "progress" ? <Check className="size-8" strokeWidth={3.4} aria-hidden /> : state === "next" ? <Play className="ml-0.5 size-8 fill-current" aria-hidden /> : number}
          </span>
        </span>
        {u.stars > 0 ? <StarPips count={u.stars} className="mt-1.5" /> : null}
        <span className={cn("mt-1 text-center font-display text-sm font-semibold leading-tight", state === "open" && "text-muted-foreground")}>{u.name}</span>
      </div>
    </li>
  );
}

function Phone({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <figure className="flex flex-col items-center gap-3">
      <div className="relative h-[780px] w-[390px] overflow-hidden rounded-[2.5rem] border-[6px] border-[#1F2937] bg-background">{children}</div>
      <figcaption className="font-display text-sm font-semibold text-muted-foreground">{label}</figcaption>
    </figure>
  );
}

function TopBar({ subject = "English", open }: { subject?: string; open?: boolean }) {
  return (
    <header className="flex h-15 shrink-0 items-center gap-2 border-b-2 bg-background px-4">
      <button
        type="button"
        className={cn("flex h-11 items-center gap-2 rounded-2xl border-2 border-b-4 bg-card pr-2.5 pl-1.5 font-display font-semibold", open && "border-violet bg-violet-soft text-[#4C1D95]")}
      >
        <SubjectIcon id="english" className="size-8 rounded-lg" iconClassName="size-4" />
        {subject}
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </button>
      <div className="ml-auto flex items-center gap-1.5">
        <StreakPill days={4} />
        <XpPill xp={1240} />
        <span className="ml-1 grid size-10 place-items-center rounded-full border-2 border-b-4 border-primary bg-secondary font-display font-semibold text-secondary-foreground">T</span>
      </div>
    </header>
  );
}

function Nav({ active }: { active: "Learn" | "Practice" }) {
  const renamed = TABS.map((t) => (t.label === "Path" ? { ...t, label: "Learn" } : t));
  const tabs = [...renamed.filter((t) => t.label === "Learn"), ...renamed.filter((t) => t.label !== "Learn")];
  return (
    <nav className="absolute inset-x-0 bottom-0 z-20 border-t-2 bg-background/95 pb-3">
      <ul className="grid grid-cols-5 gap-1 px-2 pt-1.5">
        {tabs.map(({ label, Art }) => {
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

function Trail({ dim }: { dim?: boolean }) {
  return (
    <div className={cn("flex h-full flex-col", dim && "opacity-40")}>
      <TopBar />
      <div className="flex-1 overflow-hidden px-4 pb-28">
        <section className="mt-4 flex items-center gap-3 rounded-3xl border-b-[6px] border-[#4C1D95] bg-violet px-4 py-3.5 text-white">
          <div className="flex-1">
            <p className="font-display text-xs font-semibold tracking-wide text-white/80">SECTION 1</p>
            <h2 className="font-display text-xl leading-tight font-semibold">Grammar and usage</h2>
          </div>
          <p className="text-sm font-semibold text-white/90">1 of 5 solid</p>
        </section>
        <ol className="relative mt-3 flex flex-col gap-3 py-1">
          <span aria-hidden className="absolute inset-y-6 left-1/2 -translate-x-1/2 border-l-4 border-dotted border-[#CBD5CE]" />
          {UNITS.map((u, i) => (
            <MobileNode key={u.id} unit={u} number={i + 1} state={i === 2 ? "next" : u.stars >= 3 ? "solid" : u.stars > 0 ? "progress" : "open"} offset={WIGGLE[i]} />
          ))}
        </ol>
      </div>
      <Nav active="Learn" />
    </div>
  );
}

function Sheet() {
  const [count, setCount] = useState(10);
  const [timer, setTimer] = useState(false);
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
            <span className="block text-xs text-muted-foreground">{timer ? `${count} minutes` : "Off"}</span>
          </span>
          <span className={cn("relative h-7 w-12 rounded-full transition", timer ? "bg-primary" : "bg-border")}>
            <span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition-all", timer ? "left-[1.35rem]" : "left-0.5")} />
          </span>
        </button>

        <Button variant="gold" size="xl" className="mt-5 w-full">
          <Play className="fill-current" aria-hidden />
          Practise {count} questions
        </Button>
      </div>
    </>
  );
}

function SubjectMenu() {
  const rows = [
    ["english", "English", "1 of 5 solid"],
    ["mathematics", "Maths", "3 of 13 solid"],
    ["physics", "Physics", "Soon"],
    ["chemistry", "Chemistry", "Soon"],
  ];
  return (
    <>
      <Trail dim />
      <div className="absolute inset-0 z-30 bg-black/30" />
      <div className="absolute inset-x-3 top-[4.2rem] z-40 rounded-3xl border-2 bg-card p-2">
        {rows.map(([id, name, note], i) => (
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
      <div className="flex flex-col gap-3 px-4 pt-4">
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
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {[
              ["english", "English"],
              ["mathematics", "Maths"],
              ["physics", "Physics"],
              ["chemistry", "Chemistry"],
            ].map(([id, n]) => (
              <Button key={id} variant="white" size="lg" className="h-13 justify-start gap-2 px-2.5">
                <SubjectIcon id={id} className="size-8 rounded-lg" iconClassName="size-4" />
                {n}
              </Button>
            ))}
          </div>
        </section>
        <Row icon={Trophy} tint="bg-violet-soft text-violet" title="Mock exam" note="Full UTME CBT, 2 hours" />
        <Row icon={BookOpenCheck} tint="bg-sky-soft text-sky" title="Subject practice" note="Pick a subject and topic" />
        <Row icon={Clock} tint="bg-flame-soft text-flame" title="Timed practice" note="Beat the clock" />
      </div>
      <Nav active="Practice" />
    </div>
  );
}

export default function HomeMock() {
  return (
    <div className="min-h-screen bg-muted px-6 py-10">
      <h1 className="mb-1 text-center text-3xl font-semibold">New Home: the path first</h1>
      <p className="mb-8 text-center text-muted-foreground">Mobile. Built from the real path nodes, buttons and bottom bar.</p>
      <div className="flex flex-wrap justify-center gap-10">
        <Phone label="1. Home">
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
    </div>
  );
}
