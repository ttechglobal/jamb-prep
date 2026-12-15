import Link from "next/link";
import { BookOpen, Check, ChartColumn, CalendarDays, FileText, Trophy, Zap, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { BrandBadge } from "@/components/organisations/brand-badge";
import { buttonVariants } from "@/components/ui/button";
import type { OrganisationPage } from "@/lib/organisations/client";
import { cn } from "@/lib/utils";

const FEATURES: { icon: LucideIcon; title: string; text: string; tint: string }[] = [
  { icon: FileText, title: "Every past question", text: "Real JAMB questions, each one explained.", tint: "bg-sky-soft text-sky" },
  { icon: Trophy, title: "Mock exams", text: "Four subjects, two hours, the way JAMB sets it.", tint: "bg-violet-soft text-violet" },
  { icon: CalendarDays, title: "A study plan", text: "What to study each week, up to your exam.", tint: "bg-flame-soft text-flame" },
  { icon: BookOpen, title: "Every topic", text: "Clear lessons, and the JAMB novel chapter by chapter.", tint: "bg-violet-soft text-violet" },
  { icon: Zap, title: "Quick Five", text: "Five questions when you only have two minutes.", tint: "bg-gold-soft text-gold-ink" },
  { icon: ChartColumn, title: "Your progress", text: "See which subjects are strong and which need work.", tint: "bg-sky-soft text-sky" },
];

const STEPS = [
  { title: "Create your account", text: "Your phone number and a password.", node: "bg-violet border-[#4C1D95] text-white" },
  { title: "Join and agree", text: "Give your full name. Premium starts there and then.", node: "bg-brand-bright border-primary-edge text-white" },
  { title: "Practise every day", text: "Pick your subjects and begin.", node: "bg-gold border-gold-edge text-gold-ink" },
];

/** What a visitor sees at a sponsor's link before signing in. */
export function BrandLanding({ page }: { page: OrganisationPage }) {
  const cta = (
    <Link href="/register" className={cn(buttonVariants({ size: "xl" }), "w-full sm:w-auto")}>
      Claim my sponsored place
    </Link>
  );
  return (
    <div className="flex min-h-dvh flex-col">
      {page.test ? (
        <p className="bg-gold px-4 py-2 text-center text-sm font-semibold text-gold-ink">Test link. Joining here does not use a real sponsored place.</p>
      ) : null}
      <div className="bg-brand-deep text-white">
        <header className="mx-auto flex h-14 w-full max-w-5xl items-center px-4 lg:h-16">
          <Logo tone="light" />
          <Link href="/login" className="ml-auto inline-flex h-11 items-center rounded-xl px-3 font-display font-semibold text-white hover:bg-white/10">
            Sign in
          </Link>
        </header>

        <section className="mx-auto grid w-full max-w-5xl items-center gap-10 px-4 pb-12 pt-4 sm:pt-8 lg:grid-cols-[1fr_22.5rem] lg:gap-16 lg:pb-16">
          <div>
            <div className="flex items-center gap-4">
              <BrandBadge page={page} className="size-24" />
              <p className="font-display leading-tight">
                <span className="block text-sm text-white/70">Sponsored by</span>
                <span className="text-lg font-semibold">{page.name}</span>
              </p>
            </div>
            <h1 className="mt-6 text-[2.6rem] font-semibold leading-[1.04] text-balance sm:text-5xl lg:text-6xl">Your JAMB Prep Premium is paid for</h1>
            <p className="mt-4 max-w-lg text-lg leading-snug text-white/80 text-pretty sm:text-xl">
              Join through this page and Premium switches on at once, for 6 months. No payment and no waiting.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              {cta}
              <Link
                href="/login"
                className={cn(buttonVariants({ variant: "ghost", size: "xl" }), "w-full border-2 border-white/30 text-white hover:bg-white/10 hover:text-white sm:w-auto")}
              >
                I already have an account
              </Link>
            </div>
            <p className="mt-3 text-sm text-white/70 max-sm:text-center">Places are limited and go in the order students join.</p>
          </div>

          <div aria-hidden className="mx-auto w-full max-w-xs rotate-1 rounded-3xl border-b-[6px] border-black/25 bg-white p-5 text-foreground lg:max-w-none">
            <div className="flex items-center gap-3">
              <BrandBadge page={page} className="size-14" />
              <div>
                <p className="font-display text-lg font-semibold leading-tight">Premium is on</p>
                <p className="text-sm text-muted-foreground">Paid for by {page.name}</p>
              </div>
            </div>
            <ul className="mt-4 space-y-2 text-sm font-medium">
              {["All past questions", "Mock exams", "Study plan", "All topics"].map((item) => (
                <li key={item} className="flex items-center gap-2.5 rounded-xl border-2 border-success bg-success-soft p-2.5">
                  <span className="grid size-6 place-items-center rounded-lg bg-success text-white">
                    <Check className="size-4" strokeWidth={3} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4">
        <section aria-labelledby="get-title" className="py-10 lg:py-16">
          <h2 id="get-title" className="text-3xl font-semibold leading-tight lg:text-center lg:text-4xl">
            What your place gives you
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
            {FEATURES.map(({ icon: Icon, title, text, tint }) => (
              <li key={title} className="game-card flex items-start gap-3.5 p-4 lg:flex-col lg:gap-3 lg:p-5">
                <span aria-hidden className={cn("grid size-13 shrink-0 place-items-center rounded-2xl", tint)}>
                  <Icon className="size-6.5" strokeWidth={2.2} />
                </span>
                <div>
                  <h3 className="font-display text-lg font-semibold leading-tight">{title}</h3>
                  <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="steps-title" className="pb-10 lg:pb-16">
          <h2 id="steps-title" className="text-3xl font-semibold leading-tight lg:text-center lg:text-4xl">
            How to join
          </h2>
          <ol className="mt-6 flex flex-col gap-6 lg:grid lg:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex items-center gap-4 lg:flex-col lg:text-center">
                <span aria-hidden className={cn("grid size-[4.5rem] shrink-0 place-items-center rounded-full border-b-[6px] font-display text-3xl font-semibold", step.node)}>
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-display text-xl font-semibold leading-tight">{step.title}</h3>
                  <p className="mt-0.5 text-sm text-muted-foreground">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className={cn("mb-10 grid gap-4", page.about && "lg:grid-cols-2")}>
          {page.about ? (
            <div className="game-card p-5">
              <h2 className="text-xl font-semibold">About {page.name}</h2>
              <p className="mt-1.5 text-muted-foreground">{page.about}</p>
            </div>
          ) : null}
          <div className="game-card p-5">
            <h2 className="text-xl font-semibold">What {page.name} sees</h2>
            <p className="mt-1.5 text-muted-foreground">
              Your name and how you practise: when you were last active, your streak, questions answered, scores by subject and mock results. Never your
              phone number, email or password.
            </p>
          </div>
        </section>

        <section className="mb-10 rounded-3xl border-b-[6px] border-primary-edge bg-primary px-5 py-8 text-center text-primary-foreground lg:mb-16 lg:py-10">
          <h2 className="text-3xl font-semibold leading-tight lg:text-4xl">Ready to start?</h2>
          <p className="mt-1.5 text-primary-foreground/85">It takes about a minute.</p>
          <Link href="/register" className={cn(buttonVariants({ size: "xl", variant: "outline" }), "mt-5 w-full max-w-xs text-foreground")}>
            Claim my sponsored place
          </Link>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-4 py-6 text-xs text-muted-foreground">
        JAMB Prep is an independent practice tool by Exam Prep A1 and is not affiliated with JAMB.{" "}
        <Link href="/privacy" className="underline">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
