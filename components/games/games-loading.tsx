import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** Shown until the games list is here, or when it could not be fetched. */
export function GamesLoading({ failed, retry }: { failed: boolean; retry: () => void }) {
  return failed ? (
    <div className="game-card p-4 text-center">
      <p>Couldn&apos;t load the games. Check your connection.</p>
      <Button className="mt-3" onClick={retry}>
        Try again
      </Button>
    </div>
  ) : (
    <div className="space-y-3" aria-busy="true" aria-label="Loading the games">
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}
