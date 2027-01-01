"use client";

import { useParams, useSearchParams } from "next/navigation";

/** The round this page is about: in the address, or after ?r= for a round made on the device. */
export function useRoundId() {
  const { id } = useParams<{ id?: string }>();
  const device = useSearchParams().get("r");
  return id ?? device ?? "";
}
