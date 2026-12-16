import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function BlogShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b bg-background">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-2">
          <Logo compact />
          <Link href="/blog" className="border-l pl-3 font-display text-lg font-semibold text-muted-foreground hover:text-foreground">
            Blog
          </Link>
          <Link href="/" className="ml-auto inline-flex min-h-10 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
            Practise free
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
      <footer className="border-t">
        <p className="mx-auto w-full max-w-5xl px-4 py-6 text-xs text-muted-foreground">
          JAMB Prep is an independent practice tool by Exam Prep A1 and is not affiliated with JAMB.{" "}
          <Link href="/privacy" className="underline">
            Privacy
          </Link>
        </p>
      </footer>
    </div>
  );
}
