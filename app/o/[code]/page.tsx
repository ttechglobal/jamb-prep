"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { GraduationCap, Loader2 } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { BrandBadge } from "@/components/organisations/brand-badge";
import { BrandLanding } from "@/components/organisations/brand-landing";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppState } from "@/lib/app-state";
import { HOME_HREF } from "@/lib/path/flag";
import { cleanOrgCode, clearOrg, joinOrganisation, myOrganisation, organisationPage, saveOrg, type Membership, type OrganisationPage } from "@/lib/organisations/client";
import { cn } from "@/lib/utils";

/** Where an organisation's link lands. Rules in ../jambprep-design/organisations/SPEC.md. */
export default function OrganisationPage() {
  // The code comes from the URL at request time, so the page streams in behind a Suspense boundary.
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <Join />
    </Suspense>
  );
}

const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });

interface Found {
  /** Null for a wrong or closed link. */
  page: OrganisationPage | null;
  mine: Membership | null;
  /** Who the answer is for, so signing in or out looks again. */
  member: boolean;
}

function Join() {
  const code = cleanOrgCode(useParams<{ code: string }>().code);
  const { hydrated, account, profile } = useAppState();
  const member = Boolean(account);
  const [found, setFound] = useState<Found | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!hydrated || !code) return;
    let cancelled = false;
    Promise.all([organisationPage(code), member ? myOrganisation() : null])
      .then(([page, mine]) => {
        if (cancelled) return;
        // Kept only while there is still something to do, so signing in doesn't keep bringing them back here.
        if (page && !mine) saveOrg(code);
        else clearOrg();
        setFailed(false);
        setFound({ page, mine, member });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [hydrated, code, member]);

  const current = found && found.member === member ? found : null;
  // A student who already joined still sees where they stand after the link is closed.
  const mine = current?.mine && current.mine.code === code ? current.mine : null;

  const page = current?.page ?? null;
  function onJoined(joined: Membership) {
    clearOrg();
    setFound({ page, mine: joined, member });
  }

  // Everyone gets the sponsor's whole page, signed in or not. A signed-in student has the join card in its hero,
  // so the owner sees what students see. A closed link falls through to "isn't valid".
  if (page && !failed) {
    if (!member) return <BrandLanding page={page} />;
    const panel = mine ? (
      <Joined membership={mine} onboarded={Boolean(profile)} page={page} id="join" />
    ) : current?.mine ? (
      <Card id="join" title="You've already joined one" text={`This season you are with ${current.mine.name}. You can only be with one organisation.`}>
        <Link href={HOME_HREF} className={cn(buttonVariants({ size: "xl" }), "mt-5 w-full")}>
          Go to practice
        </Link>
      </Card>
    ) : (
      <Card
        id="join"
        page={page}
        title={page.places_free ? "Claim your sponsored place" : `Join ${page.name}`}
        text={
          page.places_free
            ? `A sponsored place from ${page.name} switches Premium on at once, for 6 months: every past question, all topics, mock exams and a study plan.`
            : `Join through this page and practise for your exam. ${page.name} can follow how you are getting on.`
        }
      >
        <ConsentForm code={code!} organisation={page.name} knownName={profile?.displayName ?? ""} onJoined={onJoined} />
      </Card>
    );
    return <BrandLanding page={page} panel={panel} />;
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6">
      <Logo />
      {page?.test ? <p className="mt-4 rounded-xl bg-gold px-3 py-2 text-center text-sm font-semibold text-gold-ink">Test link. This does not use a real sponsored place.</p> : null}
      <main className="flex flex-1 flex-col justify-center">
        {failed ? (
          <Card title="We couldn't open that link" text="Check your connection, then try again.">
            <Button size="xl" className="mt-5 w-full" onClick={() => window.location.reload()}>
              Try again
            </Button>
          </Card>
        ) : mine ? (
          <Joined membership={mine} onboarded={Boolean(profile)} page={page} />
        ) : code && !current ? (
          <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" aria-label="Loading" />
        ) : !code || !page ? (
          <Card title="That link isn't valid" text="Ask your organisation to send it again.">
            <Link href="/" className={cn(buttonVariants({ size: "xl" }), "mt-5 w-full")}>
              Go to JAMBprep
            </Link>
          </Card>
        ) : current?.mine ? (
          <Card title="You've already joined one" text={`This season you are with ${current.mine.name}. You can only be with one organisation.`}>
            <Link href={HOME_HREF} className={cn(buttonVariants({ size: "xl" }), "mt-5 w-full")}>
              Go to practice
            </Link>
          </Card>
        ) : (
          <Card
            page={page}
            title="Claim your sponsored place"
            text={`A sponsored place from ${page.name} switches Premium on at once, for 6 months: every past question, all topics, mock exams and a study plan.`}
          >
            <ConsentForm code={code} organisation={page.name} knownName={profile?.displayName ?? ""} onJoined={onJoined} />
          </Card>
        )}
      </main>
    </div>
  );
}

function Card({ title, text, page, id, children }: { title: string; text: string; page?: OrganisationPage | null; id?: string; children: React.ReactNode }) {
  return (
    <div id={id} className="game-card scroll-mt-6 p-6 text-center text-foreground">
      {page ? (
        <BrandBadge page={page} className="mx-auto size-24" />
      ) : (
        <span aria-hidden className="mx-auto grid size-16 place-items-center rounded-2xl bg-sky-soft text-sky">
          <GraduationCap className="size-8" />
        </span>
      )}
      <h1 className="mt-3 text-2xl font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      {children}
    </div>
  );
}

function ConsentForm({ code, organisation, knownName, onJoined }: { code: string; organisation: string; knownName: string; onJoined: (m: Membership) => void }) {
  const [name, setName] = useState(knownName);
  const [consent, setConsent] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 3) return setError("Enter your full name.");
    if (!consent) return setError("Tick the box to continue.");
    setError(null);
    setJoining(true);
    try {
      onJoined(await joinOrganisation(code, name, consent));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't join. Try again.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4 text-left">
      <div className="space-y-1.5">
        <Label htmlFor="full-name">Your full name</Label>
        <Input id="full-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} className="h-12 text-base" />
      </div>
      <label className="flex gap-3 text-sm">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
        <span>
          I agree that {organisation} can see my name and how I practise: when I was last active, my streak, questions answered,
          scores by subject and mock results. Not my phone number, email or password. If I am under 18, my parent or guardian
          agrees. <Link href="/privacy" target="_blank" className="underline">Privacy</Link>
        </span>
      </label>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" size="xl" className="w-full" disabled={joining}>
        {joining ? <Loader2 className="animate-spin" aria-hidden /> : "Join"}
      </Button>
    </form>
  );
}

function Joined({ membership, onboarded, page, id }: { membership: Membership; onboarded: boolean; page: OrganisationPage | null; id?: string }) {
  const { name, status, until } = membership;
  const title = status === "placed" ? "Premium is on" : status === "waiting" ? `You've joined ${name}` : "Your place was removed";
  const text =
    status === "placed"
      ? `${name} has paid for your Premium. It is active now${until ? `, until ${longDate(until)}` : ""}.`
      : status === "waiting"
        ? "The sponsored places are full. You can still practise free, and if a place opens you'll get Premium."
        : `Your place with ${name} was removed. You can still practise.`;
  return (
    <Card id={id} title={title} text={text} page={page}>
      {/* A full load, so the app reads Premium afresh. */}
      <Button size="xl" className="mt-5 w-full" onClick={() => window.location.assign(onboarded ? HOME_HREF : "/onboarding")}>
        {onboarded ? "Start practising" : "Set up my subjects"}
      </Button>
    </Card>
  );
}
