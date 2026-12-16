import type { Metadata } from "next";
import { Download } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { testBuild } from "@/lib/app-test";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "JAMB Prep app testing",
  robots: { index: false, follow: false },
};

const STEPS = [
  "Tap Download. The file lands in your phone's Downloads.",
  "Open it. If Android asks, allow installs from your browser, then go back and tap Install.",
  "Use the app as you normally would, then tell us what broke, confused you or felt slow.",
];

/** Private: nothing in the app links here. Rules in ../jambprep-design/mobile-test/SPEC.md. */
export default function Page() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-14 w-full max-w-5xl items-center px-4">
        <Logo />
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-16 pt-4">
        <h1 className="font-display text-3xl font-semibold text-balance">Test the JAMB Prep app</h1>
        <p className="mt-2 mb-6 text-muted-foreground text-pretty">For invited testers, on Android phones.</p>
        <Suspense fallback={<p className="text-muted-foreground">Getting the app ready…</p>}>
          <Build />
        </Suspense>
      </main>
    </div>
  );
}

async function Build() {
  // Read at each visit: the download address expires.
  await connection();
  const build = await testBuild();
  if (!build) return <p>The test app is not available right now.</p>;
  return (
    <div className="flex flex-col gap-4">
      <a href={build.url} className={cn(buttonVariants({ size: "lg" }), "h-13 text-lg")}>
        <Download aria-hidden /> Download · {build.mb} MB
      </a>
      <p className="text-sm text-muted-foreground">Version {build.version}</p>
      <ol className="flex list-decimal flex-col gap-2 pl-5 leading-snug">
        {STEPS.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </div>
  );
}
