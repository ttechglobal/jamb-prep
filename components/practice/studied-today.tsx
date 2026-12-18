"use client";

import { Users } from "lucide-react";
import { headline, type StudiedToday } from "@/lib/study/studied-today";

/** A slim line: how many students practised today (or this week, when today is quiet). Hidden when there is nothing honest to say. */
export function StudiedTodayLine({ data }: { data: StudiedToday | null }) {
  const text = headline(data);
  if (!text) return null;
  return (
    <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
      <Users className="size-4 text-primary" aria-hidden />
      {text}
    </p>
  );
}
