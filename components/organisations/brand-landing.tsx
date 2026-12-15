import Link from "next/link";
import { BookOpen, Check, ChartColumn, CalendarDays, Eye, EyeOff, FileText, Lock, Trophy, Zap, type LucideIcon } from "lucide-react";
import { Logo, LogoMark } from "@/components/brand/logo";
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

const FACTS = [
  ["6 months", "of Premium"],
  ["No payment", "from you"],
  ["On at once", "when you join"],
];

const SEES = ["Your full name", "When you were last active", "Your streak and questions answered", "Scores by subject and mock results"];
const NEVER = ["Your phone number", "Your email address", "Your password"];

/**
 * An organisation's whole page. Visitors get buttons to sign up; a signed-in student gets `panel` (the join
 * card) in the hero instead, so the owner sees what students see. Rules in ../jambprep-design/organisations/SPEC.md.
 */
export function BrandLanding({ page, panel }: { page: OrganisationPage; panel?: React.ReactNode }) {
  const signedIn = Boolean(panel);
  // With no places left the page still brings students in under the organisation's name, but promises nothing.
  const paid = page.places_free;
  const action = paid ? "Claim my sponsored place" : "Join and start practising";
  const main = signedIn ? (
    <a href="#join" className={cn(buttonVariants({ size: "xl", variant: "gold" }), "w-full sm:w-auto")}>
      {action}
    </a>
  ) : (
    <Link href="/register" className={cn(buttonVariants({ size: "xl", variant: "gold" }), "w-full sm:w-auto")}>
      {action}
    </Link>
  );
  const steps = paid ? STEPS : STEPS.map((step, i) => (i === 1 ? { ...step, text: "Give your full name and agree." } : step));

  return (
    <div className="flex min-h-dvh flex-col pb-24 sm:pb-0">
      {page.test ? (
        <p className="bg-gold px-4 py-2 text-center text-sm font-semibold text-gold-ink">Test link. Joining here does not use a real sponsored place.</p>
      ) : null}

      <div className="relative overflow-hidden bg-brand-deep text-white">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-brand-bright/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 size-96 rounded-full bg-gold/10 blur-3xl" />

        <header className="relative mx-auto flex h-14 w-full max-w-5xl items-center px-4 lg:h-16">
          <Logo tone="light" />
          {signedIn ? null : (
            <Link href="/login" className="ml-auto inline-flex h-11 items-center rounded-xl px-3 font-display font-semibold text-white hover:bg-white/10">
              Sign in
            </Link>
          )}
        </header>

        <section className="relative mx-auto grid w-full max-w-5xl items-center gap-10 px-4 pb-14 pt-4 sm:pt-8 lg:grid-cols-[1fr_24rem] lg:gap-14 lg:pb-20">
          <div>
            <div className="inline-flex items-center gap-3 rounded-3xl bg-white/10 p-2.5 pr-5 ring-1 ring-white/15 backdrop-blur-sm">
              <BrandBadge page={page} className="size-16 rounded-2xl shadow-lg sm:size-20" />
              <span aria-hidden className="font-display text-xl text-white/50">+</span>
              <LogoMark />
              <p className="ml-1 font-display leading-tight">
                <span className="block text-xs font-medium uppercase tracking-wider text-white/60">{paid ? "Sponsored by" : "Practising with"}</span>
                <span className="block text-base font-semibold sm:text-lg">{page.name}</span>
              </p>
            </div>

            <h1 className="mt-7 text-[2.3rem] font-semibold leading-[1.05] text-balance sm:text-5xl lg:text-[3.6rem]">
              Prepare for JAMB with <span className="text-gold">{page.name}</span>
              {paid ? " behind you" : null}
            </h1>
            <p className="mt-4 max-w-xl text-lg leading-snug text-white/85 text-pretty sm:text-xl">
              {paid
                ? "Join through this page and your Premium is paid for: every past question, mock exams and a study plan, for 6 months."
                : `Join through this page and practise for your exam. ${page.name} can follow how you are getting on.`}
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              {main}
              {signedIn ? null : (
                <Link
                  href="/login"
                  className={cn(buttonVariants({ variant: "ghost", size: "xl" }), "w-full border-2 border-white/30 text-white hover:bg-white/10 hover:text-white sm:w-auto")}
                >
                  I already have an account
                </Link>
              )}
            </div>
            {paid ? (
              <>
                <p className="mt-3 text-sm text-white/70 max-sm:text-center">Places are limited and go in the order students join.</p>
                <dl className="mt-8 grid max-w-xl grid-cols-3 gap-2 sm:gap-3">
                  {FACTS.map(([big, small]) => (
                    <div key={big} className="rounded-2xl bg-white/10 px-3 py-3 text-center ring-1 ring-white/10">
                      <dt className="font-display text-base font-semibold leading-tight sm:text-xl">{big}</dt>
                      <dd className="mt-0.5 text-xs text-white/70 sm:text-sm">{small}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : null}
          </div>

          {panel ?? (paid ? <PremiumPass page={page} /> : <JoiningCard page={page} />)}
        </section>
      </div>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4">
        {paid ? (
        <section aria-labelledby="get-title" className="py-12 lg:py-20">
          <p className="font-display text-sm font-semibold tracking-wide text-primary lg:text-center">Included in your place</p>
          <h2 id="get-title" className="mt-1 text-3xl font-semibold leading-tight lg:text-center lg:text-5xl">
            Everything you need to prepare
          </h2>
          <ul className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
            {FEATURES.map(({ icon: Icon, title, text, tint }) => (
              <li key={title} className="game-card flex items-start gap-3.5 p-4 lg:flex-col lg:gap-3 lg:p-6">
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
        ) : (
          <div className="pt-12 lg:pt-20" />
        )}

        <section aria-labelledby="steps-title" className="rounded-3xl bg-secondary px-5 py-10 lg:px-10 lg:py-14">
          <h2 id="steps-title" className="text-3xl font-semibold leading-tight lg:text-center lg:text-4xl">
            How to join
          </h2>
          <ol className="mt-8 flex flex-col gap-7 lg:grid lg:grid-cols-3 lg:gap-8">
            {steps.map((step, i) => (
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

        {page.about ? (
          <section aria-labelledby="about-title" className="py-12 lg:py-20">
            <div className="game-card flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center lg:p-8">
              <BrandBadge page={page} className="size-24 border-2 border-border sm:size-28" />
              <div>
                <p className="font-display text-sm font-semibold tracking-wide text-primary">Your sponsor</p>
                <h2 id="about-title" className="mt-0.5 text-2xl font-semibold lg:text-3xl">
                  {page.name}
                </h2>
                <p className="mt-2 text-lg leading-snug text-muted-foreground text-pretty">{page.about}</p>
              </div>
            </div>
          </section>
        ) : (
          <div className="py-6" />
        )}

        <section aria-labelledby="privacy-title" className="pb-12 lg:pb-20">
          <h2 id="privacy-title" className="text-3xl font-semibold leading-tight lg:text-center lg:text-4xl">
            What {page.name} can see
          </h2>
          <p className="mt-2 text-muted-foreground lg:mx-auto lg:max-w-xl lg:text-center">
            So they can see how you are getting on. Nothing more, and you agree before you join.
          </p>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <List icon={Eye} title="They can see" items={SEES} tone="bg-success-soft text-success" mark={Check} />
            <List icon={EyeOff} title="They never see" items={NEVER} tone="bg-danger-soft text-destructive" mark={Lock} />
          </div>
          <p className="mt-4 text-sm text-muted-foreground lg:text-center">
            <Link href="/privacy" className="underline">
              Read our privacy page
            </Link>
          </p>
        </section>

        <section className="mb-12 rounded-3xl border-b-[6px] border-primary-edge bg-primary px-5 py-10 text-center text-primary-foreground lg:mb-20 lg:py-14">
          <BrandBadge page={page} className="mx-auto size-16" />
          <h2 className="mt-4 text-3xl font-semibold leading-tight lg:text-4xl">Ready to start?</h2>
          <p className="mt-1.5 text-primary-foreground/85">It takes about a minute.</p>
          {signedIn ? (
            <a href="#join" className={cn(buttonVariants({ size: "xl", variant: "white" }), "mt-5 w-full max-w-xs")}>
              {action}
            </a>
          ) : (
            <Link href="/register" className={cn(buttonVariants({ size: "xl", variant: "white" }), "mt-5 w-full max-w-xs")}>
              {action}
            </Link>
          )}
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-4 py-6 text-xs text-muted-foreground">
        JAMB Prep is an independent practice tool by Exam Prep A1 and is not affiliated with JAMB.{" "}
        <Link href="/privacy" className="underline">
          Privacy
        </Link>
      </footer>

      {signedIn ? null : (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 p-3 backdrop-blur sm:hidden">
          <Link href="/register" className={cn(buttonVariants({ size: "xl" }), "w-full")}>
            {action}
          </Link>
        </div>
      )}
    </div>
  );
}

function List({ icon: Icon, title, items, tone, mark: Mark }: { icon: LucideIcon; title: string; items: string[]; tone: string; mark: LucideIcon }) {
  return (
    <div className="game-card p-5 lg:p-6">
      <div className="flex items-center gap-3">
        <span aria-hidden className={cn("grid size-11 place-items-center rounded-xl", tone)}>
          <Icon className="size-6" />
        </span>
        <h3 className="font-display text-xl font-semibold">{title}</h3>
      </div>
      <ul className="mt-4 space-y-2.5">
        {items.map((item) => (
          <li key={item} className="flex items-center gap-3 font-medium">
            <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-lg", tone)}>
              <Mark className="size-3.5" strokeWidth={3} />
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** For visitors when no sponsored places are left: they are joining under the organisation's name, nothing more. */
function JoiningCard({ page }: { page: OrganisationPage }) {
  return (
    <div aria-hidden className="mx-auto w-full max-w-sm rotate-1 overflow-hidden rounded-3xl border-b-[6px] border-black/25 bg-white p-6 text-center text-foreground shadow-2xl lg:max-w-none">
      <BrandBadge page={page} className="mx-auto size-24 border-2 border-border" />
      <p className="mt-4 text-sm font-semibold text-muted-foreground">You are joining through</p>
      <p className="font-display text-2xl font-semibold leading-tight">{page.name}</p>
      <ul className="mt-5 space-y-2 text-left text-sm font-medium">
        {["Practise for your JAMB exam", "Build a daily streak", `${page.name} follows how you are getting on`].map((item) => (
          <li key={item} className="flex items-center gap-2.5 rounded-xl border-2 border-success bg-success-soft p-2.5">
            <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-success text-white">
              <Check className="size-4" strokeWidth={3} />
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A picture of what the student gets, for visitors. It is not a real control. */
function PremiumPass({ page }: { page: OrganisationPage }) {
  return (
    <div aria-hidden className="mx-auto w-full max-w-sm rotate-1 overflow-hidden rounded-3xl border-b-[6px] border-black/25 bg-white text-foreground shadow-2xl lg:max-w-none">
      <div className="flex items-center gap-3 bg-gold px-5 py-4 text-gold-ink">
        <BrandBadge page={page} className="size-14 border-2 border-gold-edge/40" />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider opacity-80">Premium pass</p>
          <p className="font-display text-lg font-semibold leading-tight">Paid for by {page.name}</p>
        </div>
      </div>
      <div className="p-5">
        <p className="font-display text-2xl font-semibold leading-tight">Premium is on</p>
        <p className="text-sm text-muted-foreground">6 months, starting the moment you join</p>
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
    </div>
  );
}
