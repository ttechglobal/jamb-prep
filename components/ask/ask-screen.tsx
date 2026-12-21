"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Chat } from "@/components/ask/chat";
import { CourseFinder } from "@/components/ask/course-finder";
import { LogoMark } from "@/components/brand/logo";
import { useAppState } from "@/lib/app-state";

const TABS = [
  { id: "chat", label: "Ask" },
  { id: "courses", label: "Courses" },
] as const;

/** A full screen of its own. On a phone the chat and the course finder take turns; on a desktop they sit side by side. */
export function AskScreen() {
  const { account } = useAppState();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("chat");

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-2 py-2 sm:px-4">
          <Link
            href={account ? "/practice" : "/"}
            aria-label="Back"
            className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
          <LogoMark />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold leading-tight">Ask JAMB Prep</h1>
            <p className="truncate text-xs text-muted-foreground">JAMB and admission questions</p>
          </div>
        </div>
      </header>

      <div className="px-4 pt-3 lg:hidden">
        <div className="mx-auto flex max-w-2xl gap-1 rounded-full bg-muted p-1">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className="min-h-10 flex-1 rounded-full text-sm font-semibold text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Both stay mounted, so switching keeps the chat and the school already picked. */}
      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[minmax(0,1fr)]">
        <div className={`min-h-0 flex-1 flex-col ${tab === "chat" ? "flex" : "hidden"} lg:flex`}>
          <Chat />
        </div>
        <aside
          className={`min-h-0 flex-1 overflow-y-auto px-4 py-5 lg:block lg:border-l lg:bg-card ${tab === "courses" ? "block" : "hidden"}`}
        >
          <div className="mx-auto max-w-2xl">
            <CourseFinder />
          </div>
        </aside>
      </main>
    </div>
  );
}
