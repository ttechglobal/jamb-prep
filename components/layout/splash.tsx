"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** After this long with nothing ready, the splash says what is wrong. */
const GIVE_UP = 8000;

/**
 * The opening screen, the same as the phone app's. It is part of the first HTML, so it shows before any script
 * runs, and has no minimum time. `leaving` fades it out over the screen that is now ready.
 */
export function Splash({ leaving }: { leaving?: boolean }) {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (leaving) return;
    const timer = setTimeout(() => setStuck(true), GIVE_UP);
    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    <div
      aria-busy={!leaving}
      aria-hidden={leaving || undefined}
      className={cn(
        "fixed inset-0 z-50 flex flex-col items-center justify-center gap-3.5 bg-brand-deep px-6 text-center text-white",
        leaving && "pointer-events-none opacity-0 transition-opacity duration-200 motion-reduce:hidden",
      )}
    >
      <span className="grid size-28 place-items-center rounded-[1.75rem] bg-white">
        <Image src="/icons/v2/icon-192.png" alt="" width={88} height={88} priority unoptimized />
      </span>
      <p className="font-display text-[2.1rem] font-semibold leading-tight">
        JAMB <span className="text-gold">Prep</span>
      </p>
      <p className="font-semibold text-white/85">Empowering excellence</p>
      {stuck && !leaving ? (
        <div role="alert" className="mt-6 flex max-w-xs flex-col items-center gap-3">
          <p className="text-white/90">We can&apos;t open your account. Check your internet connection.</p>
          <Button variant="white" size="lg" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}
