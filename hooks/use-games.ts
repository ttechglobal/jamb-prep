"use client";

import { useCallback, useEffect, useState } from "react";
import { getGames } from "@/lib/games/client";
import type { ExlCatalogue } from "@/lib/games/types";

/** The games list: null while it loads; `failed` when there is nothing to show and it could not be fetched. */
export function useGames() {
  const [data, setData] = useState<ExlCatalogue | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    getGames().then(
      (d) => setData(d),
      () => setFailed(true),
    );
  }, []);
  useEffect(load, [load]);

  const retry = () => {
    setFailed(false);
    load();
  };
  return { data, failed: failed && !data, retry };
}
