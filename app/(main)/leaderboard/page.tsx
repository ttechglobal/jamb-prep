"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Loader2, Minus, RefreshCw, Trophy, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { LastUpdated } from "@/components/offline/notes";
import { InviteCard } from "@/components/practice/invite-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { MINUTE, cached } from "@/lib/cache";
import { useAppState } from "@/lib/app-state";
import { levelFor } from "@/lib/game/rules";
import { remembered } from "@/lib/offline/saved";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Period = "week" | "month" | "all";
const TABS: { id: Period; label: string }[] = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "all", label: "All time" },
];

const PAGE = 10;

interface Row {
  rank: number;
  name: string;
  xp: number;
  me: boolean;
  /** Places moved since the end of yesterday: up is positive, null means not on the board then. */
  move?: number | null;
}
interface Mine {
  rank: number;
  xp: number;
  move?: number | null;
  /** XP needed to pass the next student. Null at the top. */
  gap?: number | null;
}
interface Board {
  rows: Row[];
  me: Mine | null;
  total: number;
  /** False when nobody had XP before today, so there is nothing to compare with. */
  compared: boolean;
}

const MEDAL: Record<number, string> = {
  1: "bg-gold text-gold-ink",
  2: "bg-muted text-foreground",
  3: "bg-flame-soft text-flame",
};

function parse(raw: unknown): Board {
  const r = (raw ?? {}) as { rows?: Row[]; me?: Mine | null; total?: number; compared?: boolean };
  const rows = Array.isArray(r.rows) ? r.rows : [];
  return { rows, me: r.me ?? null, total: r.total ?? rows.length, compared: r.compared ?? false };
}

async function loadBoard(period: Period, page: number) {
  const { data, error } = await supabase().rpc("get_leaderboard", { p_period: period, p_offset: page * PAGE, p_limit: PAGE });
  if (!error) return data;
  // Until the database change is applied, only the old one-argument board is there.
  if (error.code !== "PGRST202") throw error;
  const old = await supabase().rpc("get_leaderboard", { p_period: period });
  if (old.error) throw old.error;
  return old.data;
}

/** Ranks: where you stand among students. Your own progress has its own tab. */
export default function RanksPage() {
  const router = useRouter();

  useEffect(() => {
    // Old links to the "My progress" tab here go to the Progress tab.
    if (new URLSearchParams(window.location.search).get("tab") === "progress") router.replace("/progress");
  }, [router]);

  return (
    <div className="mx-auto max-w-xl">
      <Link href="/community/mock" className="game-card game-tap mb-3 flex items-center gap-3 p-4 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gold-soft text-gold-edge">
          <Trophy className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display font-semibold leading-tight">Monthly mock ranking</span>
          <span className="block text-sm text-muted-foreground">Scores out of 400, apart from XP.</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
      <Leaderboard />
    </div>
  );
}

function Leaderboard() {
  const { account } = useAppState();
  const [period, setPeriod] = useState<Period>("week");
  const [page, setPage] = useState(0);
  const [boards, setBoards] = useState<Record<string, Board>>({});
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (p: Period, n: number) => {
    setLoading(true);
    setFailed(false);
    try {
      const data = await cached(`user:leaderboard:${p}:${n}`, MINUTE, () => remembered(`leaderboard:${p}:${n}`, () => loadBoard(p, n)));
      setBoards((b) => ({ ...b, [`${p}:${n}`]: parse(data) }));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(period, page);
  }, [load, period, page]);

  const board = boards[`${period}:${page}`];
  // Your place is the same on every page, so the first page's copy keeps it on screen while another loads.
  const first = boards[`${period}:0`];
  const pages = first ? Math.max(1, Math.ceil(first.total / PAGE)) : 1;

  return (
    <div>
      <header className="mb-4 flex items-center gap-3">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gold text-gold-ink">
          <Trophy className="size-6" strokeWidth={2.4} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-semibold leading-tight">Leaderboard</h1>
          <p className="text-muted-foreground">Top students by XP.</p>
        </div>
        <button
          type="button"
          onClick={() => void load(period, page)}
          disabled={loading}
          aria-label="Refresh leaderboard"
          className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          <RefreshCw className={cn("size-5", loading && "animate-spin")} aria-hidden />
        </button>
      </header>

      <div role="tablist" aria-label="Period" className="mb-4 flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={period === t.id}
            onClick={() => {
              setPeriod(t.id);
              setPage(0);
            }}
            className={cn(
              "h-10 flex-1 rounded-xl border-2 px-2 font-display text-sm font-semibold transition-colors",
              period === t.id ? "border-primary bg-secondary text-secondary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <LastUpdated name={`leaderboard:${period}:${page}`} className="mb-4" />

      {account && first ? <YourPlace board={first} period={period} /> : null}

      {!board && loading ? (
        <div className="grid place-items-center py-16 text-muted-foreground" aria-busy="true">
          <Loader2 className="size-7 animate-spin" aria-hidden />
        </div>
      ) : failed && !board ? (
        <div className="game-card p-6 text-center">
          <p className="font-display text-xl font-semibold">The board did not load</p>
          <p className="mt-1 text-muted-foreground">Check your connection and try again.</p>
          <button type="button" onClick={() => void load(period, page)} className={buttonVariants({ size: "lg", className: "mt-4" })}>
            Try again
          </button>
        </div>
      ) : board && board.total === 0 ? (
        <div className="game-card p-6 text-center">
          <p className="font-display text-xl font-semibold">No scores yet</p>
          <p className="mt-1 text-muted-foreground">Nobody has scored in this period. Be the first!</p>
          <Link href="/practice" className={buttonVariants({ size: "lg", className: "mt-4" })}>
            Start practising
          </Link>
        </div>
      ) : board ? (
        <>
          <ol className="game-card overflow-hidden">
            {board.rows.map((r, i) => (
              <RowItem key={`${r.rank}-${i}`} row={r} first={i === 0} showRank={period === "all"} compared={board.compared} />
            ))}
          </ol>
          {pages > 1 ? (
            <nav aria-label="Leaderboard pages" className="mt-3 flex items-center gap-3">
              <Button variant="outline" size="lg" disabled={page === 0} onClick={() => setPage(page - 1)}>
                <ChevronLeft aria-hidden /> Previous
              </Button>
              <p className="flex-1 text-center text-sm font-semibold text-muted-foreground">
                {page + 1} of {pages}
              </p>
              <Button variant="outline" size="lg" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
                Next <ChevronRight aria-hidden />
              </Button>
            </nav>
          ) : null}
          {period === "week" ? <p className="mt-2 text-xs text-muted-foreground">Resets every Monday.</p> : null}
        </>
      ) : null}

      {account ? (
        <div className="mt-4">
          <InviteCard />
        </div>
      ) : null}

      {!account ? (
        <div className="game-card mt-4 p-4">
          <p className="font-display text-lg font-semibold">Want your name here?</p>
          <p className="mt-0.5 text-sm text-muted-foreground">Create a free account and your XP counts toward the board.</p>
          <Link href="/register" className={buttonVariants({ size: "lg", className: "mt-3 w-full" })}>
            Create account
          </Link>
        </div>
      ) : null}
    </div>
  );
}

const PERIOD_WORDS: Record<Period, string> = { week: "this week", month: "this month", all: "of all time" };

/** Where the student stands, how that changed since yesterday, and what it takes to climb. */
function YourPlace({ board, period }: { board: Board; period: Period }) {
  const { me } = board;
  return (
    <section aria-label="Your position" className="mb-4 rounded-3xl border-b-[6px] border-primary-edge bg-primary p-4 text-primary-foreground">
      {me ? (
        <>
          <div className="flex items-center gap-3">
            <p className="font-display text-4xl font-semibold leading-none">#{me.rank}</p>
            <div className="min-w-0 flex-1">
              <p className="font-display font-semibold leading-tight">Your position {PERIOD_WORDS[period]}</p>
              <p className="text-sm text-primary-foreground/85">
                {me.xp.toLocaleString("en-NG")} XP, out of {board.total} {board.total === 1 ? "student" : "students"}
              </p>
            </div>
            {board.compared ? <Movement move={me.move} label /> : null}
          </div>
          <p className="mt-3 text-sm font-semibold">
            {me.gap ? `${me.gap.toLocaleString("en-NG")} more XP moves you up.` : me.rank === 1 ? "You are on top. Keep practising to stay there." : "Practise to move up."}
          </p>
        </>
      ) : (
        <p className="font-display text-lg font-semibold leading-snug">You are not on the board {period === "all" ? "yet" : PERIOD_WORDS[period]}. Practise to get a position.</p>
      )}
      <Link href="/practice" className={buttonVariants({ variant: "white", size: "lg", className: "mt-3 w-full" })}>
        Practise now
      </Link>
    </section>
  );
}

/** Up, down, the same, or new on the board since the end of yesterday. */
function Movement({ move, label }: { move?: number | null; label?: boolean }) {
  const Icon = move == null ? null : move > 0 ? ArrowUp : move < 0 ? ArrowDown : Minus;
  const words = move == null ? "New on the board" : move > 0 ? `Up ${move} since yesterday` : move < 0 ? `Down ${-move} since yesterday` : "Same place as yesterday";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 font-display text-xs font-semibold",
        label ? "rounded-full bg-white px-2.5 py-1" : "w-9 justify-end",
        move != null && move > 0 ? "text-success" : move != null && move < 0 ? "text-destructive" : "text-muted-foreground",
      )}
      title={words}
    >
      <span className="sr-only">{words}</span>
      {Icon ? <Icon className="size-3.5" strokeWidth={3} aria-hidden /> : null}
      <span aria-hidden>{move == null ? "New" : move === 0 ? "" : Math.abs(move)}</span>
    </span>
  );
}

function RowItem({ row, first, showRank, compared }: { row: Row; first: boolean; showRank?: boolean; compared: boolean }) {
  return (
    <li className={cn("flex items-center gap-3 px-4 py-2.5", !first && "border-t border-border", row.me && "bg-secondary")}>
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-full font-display text-sm font-semibold",
          MEDAL[row.rank] ?? "bg-muted text-foreground",
        )}
      >
        {row.rank}
      </span>
      <span className="min-w-0 flex-1 truncate font-semibold">
        {row.name}
        {row.me ? <span className="ml-1.5 text-xs font-semibold text-primary">(you)</span> : null}
        {showRank ? (
          <span className="block text-xs font-medium text-muted-foreground">
            Level {levelFor(row.xp).level} · {levelFor(row.xp).title}
          </span>
        ) : null}
      </span>
      {compared ? <Movement move={row.move} /> : null}
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold-soft px-2.5 py-0.5 font-display text-sm font-semibold text-gold-ink">
        <Zap className="size-3.5 fill-gold text-gold-edge" aria-hidden />
        {row.xp.toLocaleString("en-NG")}
      </span>
    </li>
  );
}
