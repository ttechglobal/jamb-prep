"use client";

import Link from "next/link";
import { PriceText } from "@/components/premium/price";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Crown, Gift, Pencil } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { LevelBar, SubjectIcon } from "@/components/game/game-ui";
import { OfflineCard } from "@/components/offline/offline-card";
import { DeviceSettings } from "@/components/pwa/device-settings";
import { StudyTimes } from "@/components/study/study-times";
import { SubjectPicker, isValidSubjectSelection } from "@/components/profile/subject-picker";
import { SubjectTargets } from "@/components/profile/subject-targets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppState } from "@/lib/app-state";
import { SUBJECTS } from "@/lib/catalog";
import { UTME_FORMAT } from "@/lib/exam-format";
import { targetsFor, totalTarget } from "@/lib/profile";
import { accountLabel } from "@/lib/auth/phone";
import { sendRounds, waitingRounds } from "@/lib/offline/upload";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function SettingsPage() {
  return (
    <Suspense>
      <Settings />
    </Suspense>
  );
}

function Settings() {
  const { account, profile } = useAppState();
  const edit = useSearchParams().get("edit");
  if (!account || !profile) return null;
  return <ProfileForm email={accountLabel(account.email)} profile={profile} startWith={edit === "targets" ? "targets" : null} editStudy={edit === "study"} />;
}

type Section = "name" | "subjects" | "targets";

/**
 * The profile: who you are, what you are aiming for, and the settings. Progress has its own tab. Each thing shows as
 * plain text and tapping Edit opens just that one, so nothing is editable by accident.
 */
function ProfileForm({ email, profile, startWith, editStudy }: { email: string; profile: Profile; startWith: Section | null; editStudy: boolean }) {
  const router = useRouter();
  const { saveProfile, signOut, progress } = useAppState();
  const [name, setName] = useState(profile.displayName);
  const [course, setCourse] = useState(profile.desiredCourse ?? "");
  const [subjects, setSubjects] = useState(profile.subjectIds);
  const [targets, setTargets] = useState(profile.subjectTargets);
  const [open, setOpen] = useState<Record<Section, boolean>>({ name: false, subjects: false, targets: startWith === "targets" });
  const [saving, setSaving] = useState(false);

  // Arriving to change the score opens it ready to change.
  useEffect(() => {
    if (startWith === "targets") document.getElementById("goal")?.scrollIntoView({ block: "start" });
  }, [startWith]);

  const subjectsValid = isValidSubjectSelection(subjects);
  const valid = name.trim().length >= 2 && subjectsValid;
  const savedTargets = targetsFor(profile.subjectIds, profile.subjectTargets);
  const draftTargets = targetsFor(subjectsValid ? subjects : profile.subjectIds, targets);
  const dirty =
    name.trim() !== profile.displayName ||
    course.trim() !== (profile.desiredCourse ?? "") ||
    subjects.join() !== profile.subjectIds.join() ||
    JSON.stringify(Object.entries(draftTargets).sort()) !== JSON.stringify(Object.entries(savedTargets).sort());

  function toggle(section: Section) {
    if (open[section]) {
      // Closing without saving puts the saved value back.
      if (section === "name") setName(profile.displayName);
      if (section === "subjects") setSubjects(profile.subjectIds);
      if (section === "targets") setTargets(profile.subjectTargets);
    }
    setOpen((o) => ({ ...o, [section]: !o[section] }));
  }

  async function save() {
    if (!valid || saving) return;
    setSaving(true);
    try {
      await saveProfile({ displayName: name.trim(), subjectIds: subjects, subjectTargets: targetsFor(subjects, targets), desiredCourse: course.trim() });
      setOpen({ name: false, subjects: false, targets: false });
      toast.success("Profile saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const scores = targetsFor(profile.subjectIds, profile.subjectTargets);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <header>
        <div className="flex items-center gap-3.5">
          <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full border-2 border-b-4 border-primary bg-secondary font-display text-2xl font-semibold text-secondary-foreground">
            {profile.displayName.trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-semibold leading-tight sm:text-3xl">{profile.displayName}</h1>
            <p className="truncate text-sm text-muted-foreground">{email}</p>
          </div>
          <EditButton label="name" editing={open.name} onToggle={() => toggle("name")} />
        </div>
        {open.name ? (
          <div className="mt-3">
            <Label htmlFor="name" className="sr-only">
              Display name
            </Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoFocus className="h-12 text-base" />
          </div>
        ) : null}
        <Link
          href="/levels"
          aria-label="Your level and ranks"
          className="-mx-2 mt-3 block rounded-xl px-2 py-1 transition hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <LevelBar xp={progress.xp} />
        </Link>
      </header>

      <section id="goal" className="game-card scroll-mt-20 p-4" aria-labelledby="goal-title">
        <div className="flex items-center gap-3">
          <h2 id="goal-title" className="min-w-0 flex-1 text-lg font-semibold">
            Desired JAMB score
          </h2>
          {open.targets ? null : (
            <p className="shrink-0 font-display text-2xl font-semibold leading-none">
              {totalTarget(profile)}
              <span className="text-sm font-medium text-muted-foreground"> / {UTME_FORMAT.maxTotal}</span>
            </p>
          )}
        </div>

        {open.subjects ? (
          <div className="mt-3">
            <SubjectPicker value={subjects} onChange={setSubjects} />
          </div>
        ) : open.targets ? null : (
          <ul className="mt-2">
            {profile.subjectIds.map((id) => (
              <li key={id} className="flex items-center gap-3 border-t-2 py-2.5 first:border-t-0">
                <SubjectIcon id={id} className="size-9 rounded-lg" iconClassName="size-4" />
                <span className="min-w-0 flex-1 font-medium leading-tight">{SUBJECTS.find((s) => s.id === id)?.name}</span>
                <span className="font-display text-lg font-semibold leading-none">{scores[id]}</span>
              </li>
            ))}
          </ul>
        )}

        {open.targets ? (
          <div className="mt-3">
            <p className="mb-3 text-sm text-muted-foreground">Your goals, not a prediction.</p>
            <SubjectTargets subjectIds={subjectsValid ? subjects : profile.subjectIds} value={targets} onChange={setTargets} />
          </div>
        ) : null}

        <div className="mt-2 grid grid-cols-2 gap-2 border-t-2 pt-3">
          <Button variant="outline" size="lg" onClick={() => toggle("targets")}>
            {open.targets ? "Cancel score" : "Edit score"}
          </Button>
          <Button variant="outline" size="lg" onClick={() => toggle("subjects")}>
            {open.subjects ? "Cancel subjects" : "Change subjects"}
          </Button>
        </div>
      </section>

      <section className="game-card p-4">
        <Label htmlFor="course" className="text-lg font-semibold">
          Course you want to study
        </Label>
        <Input id="course" value={course} onChange={(e) => setCourse(e.target.value)} maxLength={60} placeholder="e.g. Medicine" className="mt-2 h-12 text-base" />
        <p className="mt-1.5 text-sm text-muted-foreground">Shown with your name on the monthly mock ranking.</p>
      </section>

      <StudyTimes startEditing={editStudy} />

      <nav aria-label="Account" className="game-card divide-y-2 px-4">
        <RowLink href="/upgrade" icon={Crown} title="Premium" description={<PriceText />} />
        <RowLink href="/invite" icon={Gift} title="Invite friends" description="Earn rewards" />
      </nav>

      <OfflineCard subjectIds={profile.subjectIds} />

      <DeviceSettings />

      <Button
        variant="outline"
        size="lg"
        className="w-full"
        onClick={async () => {
          // Rounds played offline go up first. Any that cannot are lost on signing out, so they are asked.
          await sendRounds();
          const waiting = await waitingRounds().catch(() => 0);
          const question = `${waiting === 1 ? "1 round has" : `${waiting} rounds have`} not been sent to your account yet. Sign out and lose ${waiting === 1 ? "it" : "them"}?`;
          if (waiting && !window.confirm(question)) return;
          await signOut();
          router.push("/");
        }}
      >
        Sign out
      </Button>

      {dirty ? (
        <div className="sticky bottom-0 z-10 -mx-4 border-t-2 bg-background px-4 pb-4 pt-3">
          <Button size="xl" className="w-full" disabled={!valid || saving} onClick={save}>
            Save changes
          </Button>
          {!valid ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              {name.trim().length < 2 ? "Enter a name of at least 2 letters." : "Choose three subjects besides Use of English."}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function RowLink({ href, icon: Icon, title, description }: { href: string; icon: typeof Gift; title: string; description: React.ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-3 py-3.5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold-ink">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium leading-tight">{title}</span>
        <span className="block text-sm text-muted-foreground">{description}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

function EditButton({ label, editing, onToggle }: { label: string; editing: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={`${editing ? "Cancel editing" : "Edit"} ${label}`}
      className={cn(
        "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-muted",
        "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        editing ? "text-muted-foreground" : "text-primary",
      )}
    >
      {editing ? (
        "Cancel"
      ) : (
        <>
          <Pencil className="size-4" aria-hidden /> Edit
        </>
      )}
    </button>
  );
}
