"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, ChevronDown, Clock, Loader2, Play } from "lucide-react";
import { UpsellDialog } from "@/components/premium/upsell-dialog";
import { usePremium } from "@/hooks/use-premium";
import { isFreeUnit } from "@/lib/free-access";
import { useEffect, useMemo, useRef, useState } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { CheckNode, PathNode } from "@/components/path/path-node";
import { UnitSheet, type SheetTarget } from "@/components/path/unit-sheet";
import { StudyTabs } from "@/components/study/study-tabs";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStartSession } from "@/hooks/use-start-session";
import { useAppState } from "@/lib/app-state";
import { SUBJECTS } from "@/lib/catalog";
import { quickFive } from "@/lib/engine/presets";
import { getPath, getPathOverview, setPathPrefs } from "@/lib/path/client";
import { buildSections, isStarted, nextUnit } from "@/lib/path/layout";
import type { PathData, PathOrder, PathOverview, PathUnit } from "@/lib/path/types";
import { cn } from "@/lib/utils";

/** Sideways wiggle for the trail, in pixels, repeating every four nodes. */
const WIGGLE = [0, 52, 0, -52];

const BANNER = [
  "bg-violet border-[#4C1D95]",
  "bg-sky border-[#075985]",
  "bg-primary border-primary-edge",
];

function unitTarget(ordered: PathUnit[], index: number): SheetTarget {
  const unit = ordered[index];
  const total = ordered.reduce((sum, u) => sum + u.questionCount, 0);
  return { kind: "unit", unit, number: index + 1, share: unit.questionCount ? Math.round(total / unit.questionCount) : 0 };
}

/** All topics. A student's trail for their subject, with nothing else in the way. Everything else is one tap away in the bars. */
export function PathView() {
  const { profile } = useAppState();
  const params = useSearchParams();
  // English is in the list like any subject, but it is never the one the path opens on by itself.
  const subjects = profile?.subjectIds ?? [];
  const [overview, setOverview] = useState<PathOverview | null>(null);
  const [overviewFailed, setOverviewFailed] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [today] = useState(() => Math.floor((Date.now() + 3_600_000) / 86_400_000)); // Lagos days

  useEffect(() => {
    let live = true;
    getPathOverview()
      .then((o) => live && setOverview(o))
      .catch(() => live && setOverviewFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const hasPath = (id: string) => overview?.subjects.some((s) => s.subjectId === id) ?? false;
  const fromUrl = params.get("s");
  const chosen = picked ?? (fromUrl && subjects.includes(fromUrl) ? fromUrl : null);

  // With no choice made, the subject changes each day: round through the ones that have a path.
  const ready = overview !== null || overviewFailed;
  const withPath = subjects.filter(hasPath);
  const byDefault = (ids: string[]) => {
    const others = ids.filter((id) => id !== "english");
    return others.length > 0 ? others : ids;
  };
  const pool = byDefault(withPath.length > 0 ? withPath : subjects);
  const subjectId = chosen ?? (ready ? (pool[today % pool.length] ?? null) : null);

  if (!profile || subjects.length === 0) return null;

  if (!subjectId) {
    return (
      <div className="mx-auto max-w-xl lg:max-w-3xl" aria-busy="true" aria-label="Loading your path">
        <Skeleton className="h-10 w-40 rounded-2xl" />
        <Skeleton className="mt-4 h-16 rounded-3xl" />
        <Skeleton className="mx-auto mt-4 size-20 rounded-full" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl lg:max-w-3xl">
      <StudyTabs active="topics" className="mb-3" />
      <SubjectPath
        key={subjectId}
        subjectId={subjectId}
        openId={params.get("open")}
        picker={<SubjectPicker subjects={subjects} active={subjectId} overview={overview} onPick={setPicked} />}
      />
    </div>
  );
}

/**
 * A short name for the subject button, so a long one (Chemistry, Literature) never pushes the order switch beside it
 * out of shape. The list under the button still shows the full short name.
 */
const BUTTON_NAME: Record<string, string> = {
  chemistry: "Chem",
  literature: "Lit",
  economics: "Econ",
  accounting: "Acct",
  commerce: "Comm",
  biology: "Bio",
  physics: "Phys",
};

/** The subject button. It opens a short list under itself. */
function SubjectPicker({
  subjects,
  active,
  overview,
  onPick,
}: {
  subjects: string[];
  active: string;
  overview: PathOverview | null;
  onPick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const current = SUBJECTS.find((s) => s.id === active);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(
          "flex h-10 shrink-0 items-center gap-2 rounded-2xl border-2 border-b-4 bg-card pr-2.5 pl-1.5 font-display font-semibold transition focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          open && "border-violet bg-violet-soft text-[#4C1D95]",
        )}
      >
        <SubjectIcon id={active} className="size-7 rounded-lg" iconClassName="size-4" />
        {BUTTON_NAME[active] ?? current?.shortName}
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </button>

      {open ? (
        <div role="listbox" aria-label="Subjects" className="absolute top-12 left-0 z-20 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-1 rounded-3xl border-2 bg-card p-2 shadow-lg">
          {subjects.map((id) => {
            const subject = SUBJECTS.find((s) => s.id === id);
            const summary = overview?.subjects.find((s) => s.subjectId === id);
            const soon = overview !== null && !summary;
            const on = id === active;
            return (
              <button
                key={id}
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => {
                  onPick(id);
                  setOpen(false);
                }}
                className={cn(
                  "flex items-center gap-3 rounded-2xl p-2.5 text-left font-display font-semibold transition focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  on ? "bg-violet-soft text-[#4C1D95]" : "hover:bg-muted",
                )}
              >
                <SubjectIcon id={id} className="size-10 rounded-xl" />
                <span className="flex-1">{subject?.shortName}</span>
                <span className="text-xs font-bold text-muted-foreground">{soon ? "Soon" : summary ? `${summary.started} / ${summary.unitCount}` : ""}</span>
                {on ? <Check className="size-5" strokeWidth={3} aria-hidden /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/** A small two-way switch: the topics JAMB asks most first, or the syllabus order. */
function OrderToggle({ order, onChange }: { order: PathOrder; onChange: (o: PathOrder) => void }) {
  return (
    <div role="group" aria-label="Order" className="inline-grid grid-cols-2 rounded-xl bg-muted p-0.5">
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
          className={cn(
            "rounded-[0.6rem] px-3 py-1.5 font-display text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            order === value ? "bg-card shadow-[0_2px_0_0_var(--border)]" : "text-muted-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function SubjectPath({ subjectId, openId, picker }: { subjectId: string; openId: string | null; picker: React.ReactNode }) {
  const { start, starting } = useStartSession();
  const [data, setData] = useState<PathData | null>(null);
  const [failed, setFailed] = useState(false);
  const [order, setOrder] = useState<PathOrder>("asked");
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [upsell, setUpsell] = useState(false);
  const premium = usePremium();
  // A free account gets the first three topics of the syllabus and of most asked. The rest show a lock and open the Premium sheet.
  const isLocked = (u: PathUnit) => !premium && !isFreeUnit(u);
  const subject = SUBJECTS.find((s) => s.id === subjectId);

  useEffect(() => {
    let live = true;
    getPath(subjectId)
      .then((d) => {
        if (!live) return;
        const initial = d.prefs.order ?? "asked";
        setData(d);
        setOrder(initial);
        // A link that names a topic opens that topic's sheet straight away.
        if (openId) {
          const list = buildSections(d.units, initial, d.checkpoints).flatMap((s) => s.units);
          const i = list.findIndex((u) => u.id === openId);
          if (i >= 0) {
            if (!premium && !isFreeUnit(list[i])) setUpsell(true);
            else setSheet(unitTarget(list, i));
          }
        }
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // The sheet to open is only read once, when the path first loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId]);

  const sections = useMemo(() => (data ? buildSections(data.units, order, data.checkpoints) : []), [data, order]);
  // The same order as on screen, so a topic's number matches its place on the trail.
  const ordered = useMemo(() => sections.flatMap((s) => s.units), [sections]);
  // "Next up" only points at a topic this student can open.
  const next = data ? nextUnit(data.units.filter((u) => !isLocked(u)), order) : null;

  function chooseOrder(value: PathOrder) {
    if (value === order) return;
    setOrder(value);
    void setPathPrefs(null, value).catch(() => {});
  }

  function begin(count: number, durationSec: number | null, feedback: "instant" | "end") {
    if (!sheet) return;
    if (sheet.kind === "unit") {
      start({
        mode: "subject",
        subjectIds: [subjectId],
        unitId: sheet.unit.id,
        count,
        feedback,
        ...(durationSec ? { durationSec } : {}),
      });
    } else {
      start({ mode: "subject", subjectIds: [subjectId], unitIds: sheet.unitIds, checkpoint: true, count: 10, feedback: "instant" });
    }
  }

  const controls = (
    <div className="flex items-center justify-between gap-3">
      {picker}
      <OrderToggle order={order} onChange={chooseOrder} />
    </div>
  );

  if (failed) {
    return (
      <div>
        {controls}
        <p className="mt-6 rounded-2xl bg-danger-soft p-4 text-sm">Couldn&apos;t load this path. Check your connection and refresh.</p>
      </div>
    );
  }
  if (!data) {
    return (
      <div aria-busy="true" aria-label="Loading your path">
        {controls}
        <div className="mt-4 space-y-3 lg:max-w-xl">
          <Skeleton className="h-16 rounded-3xl" />
          <Skeleton className="mx-auto size-20 rounded-full" />
          <Skeleton className="mx-auto size-20 rounded-full" />
        </div>
      </div>
    );
  }

  if (data.units.length === 0) {
    return (
      <div>
        {controls}
        <section className="game-card mt-4 p-5 text-center">
          <span aria-hidden className="mx-auto grid size-[4.5rem] place-items-center rounded-full border-b-[6px] border-[#CBD5CE] bg-muted text-muted-foreground">
            <Clock className="size-8" />
          </span>
          <h2 className="mt-3.5 font-display text-2xl font-semibold leading-tight">{subject?.name} path is coming</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-snug text-muted-foreground">
            This subject needs its questions sorted by topic first, and we are working on it. Until then, practise {subject?.shortName} the usual
            ways. Your answers will count toward the path when it opens.
          </p>
          <div className="mx-auto mt-4 flex max-w-sm flex-col gap-2.5">
            <button
              type="button"
              disabled={starting}
              onClick={() => start(quickFive([subjectId]))}
              className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}
            >
              Quick Five in {subject?.shortName}
            </button>
            <Link href={`/practice/subject?s=${subjectId}`} className={buttonVariants({ variant: "outline", size: "xl", className: "w-full" })}>
              Choose a topic
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const nextIndex = next ? ordered.findIndex((u) => u.id === next.id) : -1;
  let counter = 0;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start lg:gap-8">
      <div>
        {controls}
        {sections.map((section) => (
          <section key={section.index} aria-label={section.title} className="mt-4">
            <div className={cn("flex items-center gap-3 rounded-3xl border-b-[6px] px-4 py-3.5 text-white", BANNER[section.index % BANNER.length])}>
              <div className="flex-1">
                <p className="font-display text-xs font-semibold tracking-wide text-white/80">SECTION {section.index + 1}</p>
                <h2 className="font-display text-xl leading-tight font-semibold">{section.title}</h2>
              </div>
              <p className="text-sm font-semibold text-white/90">
                {section.units.filter(isStarted).length} of {section.units.length} started
              </p>
            </div>

            <ol className="relative mt-3 flex flex-col gap-3 py-1 lg:gap-5 lg:pl-6">
              <span
                aria-hidden
                className="absolute inset-y-6 left-1/2 -translate-x-1/2 border-l-4 border-dotted border-[#CBD5CE] lg:left-[7.25rem] lg:translate-x-0"
              />
              {section.units.map((unit) => {
                const i = counter++;
                return (
                  <PathNode
                    key={unit.id}
                    unit={unit}
                    number={i + 1}
                    isNext={next?.id === unit.id}
                    offset={WIGGLE[i % WIGGLE.length]}
                    locked={isLocked(unit)}
                    onOpen={() => {
                      if (isLocked(unit)) setUpsell(true);
                      else setSheet(unitTarget(ordered, i));
                    }}
                  />
                );
              })}
              {section.check ? (
                <CheckNode
                  offset={0}
                  done={section.check.done}
                  locked={section.units.some(isLocked)}
                  onOpen={() =>
                    section.units.some(isLocked)
                      ? setUpsell(true)
                      : setSheet({
                      kind: "check",
                      unitIds: section.check!.unitIds,
                      names: section.units.map((u) => u.name),
                    })
                  }
                />
              ) : null}
            </ol>
          </section>
        ))}
      </div>

      {next && nextIndex >= 0 ? (
        <aside className="hidden pt-14 lg:sticky lg:top-6 lg:block">
          <section aria-label="Next up" className="game-card border-violet/40 bg-violet-soft/40 p-4">
            <p className="font-display text-xs font-semibold tracking-wide text-violet">NEXT UP</p>
            <p className="mt-0.5 font-display text-xl leading-tight font-semibold">{next.name}</p>
            <Button variant="gold" size="xl" className="mt-3 w-full" disabled={starting} onClick={() => setSheet(unitTarget(ordered, nextIndex))}>
              {starting ? <Loader2 className="animate-spin" aria-hidden /> : <Play className="fill-current" aria-hidden />}
              Start
            </Button>
          </section>
        </aside>
      ) : null}

      <UnitSheet target={sheet} starting={starting} onStart={begin} onClose={() => setSheet(null)} />
      <UpsellDialog open={upsell} onClose={() => setUpsell(false)} />
    </div>
  );
}
