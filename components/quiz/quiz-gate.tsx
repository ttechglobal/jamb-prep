import Link from "next/link";
import { Lock, Play, Users } from "lucide-react";
import { Hero } from "@/components/plan/ui";
import { MockInvite } from "@/components/quiz/mock-invite";
import { PremiumCard } from "@/components/premium/premium-card";
import { buttonVariants } from "@/components/ui/button";
import type { QuizAccess, QuizInfo } from "@/lib/quiz/client";
import { cn } from "@/lib/utils";

/** Why a quiz is not open to this student yet, and the one thing that opens it. */
export function QuizGate({ code, info, access, base }: { code: string; info: QuizInfo; access: Exclude<QuizAccess, "ok">; base: "/quiz" | "/community" }) {
  if (access === "mock_used") {
    return (
      <div className={cn("mx-auto flex w-full max-w-xl flex-col gap-3", base === "/quiz" && "px-4 pb-8 pt-6")}>
        <div className="space-y-3 text-center">
          <Hero icon={<Lock />} className="border-[#C4B5FD] bg-violet-soft text-violet" />
          <p className="font-display text-sm font-semibold text-muted-foreground">{info.title}</p>
          <h1 className="text-[1.75rem] leading-tight font-semibold">You have used your free mock</h1>
          <p className="text-[0.95rem] text-muted-foreground">Get Premium to take every monthly mock, or invite your friends.</p>
        </div>
        <PremiumCard title="Take every mock">Every monthly mock, the full study plan and thousands of questions.</PremiumCard>
        <MockInvite code={code} friends={info.meter?.friends ?? 0} />
        <Link href={`/login?mock=${code}`} className="min-h-11 py-2 text-center font-display font-semibold text-primary">
          I already have an account
        </Link>
        <Link href={base === "/community" ? "/community/mock" : "/mock"} className={buttonVariants({ variant: "outline", size: "xl", className: "w-full" })}>
          See the top scorers
        </Link>
      </div>
    );
  }
  const locked = access === "premium_required";
  const what = info.kind === "mock" ? "mock" : "quiz";
  return (
    <div className={cn("mx-auto flex w-full max-w-xl flex-col gap-3", base === "/quiz" && "min-h-dvh px-4 pb-8 pt-6")}>
      <div className="flex flex-1 flex-col justify-center gap-4 text-center">
        <Hero icon={locked ? <Lock /> : <Users />} className="border-[#C4B5FD] bg-violet-soft text-violet" />
        <p className="font-display text-sm font-semibold text-muted-foreground">{info.title}</p>
        <h1 className="text-[1.75rem] leading-tight font-semibold">
          {locked ? `This ${what} is on Premium` : access === "plan_required" ? "First, build your study plan" : "First, create your free account"}
        </h1>
        <p className="text-[0.95rem] text-muted-foreground">
          {locked
            ? "Your two free weeks do not cover it. Premium keeps you in every community quiz and mock."
            : access === "plan_required"
              ? `The community ${what} is part of the study plan. Build yours and we will bring you straight back to it.`
              : `The community ${what} is part of the study plan. Create an account, build your plan, then open this link again.`}
        </p>
      </div>
      {locked ? (
        <PremiumCard title="Stay in the competition">Your full study plan and thousands of questions come with it.</PremiumCard>
      ) : access === "plan_required" ? (
        <Link href={`/plan?next=${encodeURIComponent(`${base}/${code}`)}`} className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
          <Play className="fill-current" aria-hidden /> Build my study plan
        </Link>
      ) : (
        <Link href="/register" className={buttonVariants({ variant: "gold", size: "xl", className: "w-full" })}>
          Create free account
        </Link>
      )}
      <Link href="/practice" className={buttonVariants({ variant: "outline", size: "xl", className: "w-full" })}>
        Not now
      </Link>
    </div>
  );
}
