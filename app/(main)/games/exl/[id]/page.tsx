"use client";

import { useParams } from "next/navigation";
import { ExlPlayer } from "@/components/games/exl-player";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <ExlPlayer id={id} />;
}
