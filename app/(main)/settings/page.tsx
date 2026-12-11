"use client";

import Link from "next/link";
import { PriceText } from "@/components/premium/price";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Gift, Pencil, Target } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { LevelBar, SubjectIcon } from "@/components/game/game-ui";
import { DeviceSettings } from "@/components/pwa/device-settings";
import { ProgressSection } from "@/components/progress/progress-section";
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
  return (
    <ProfileTabs
      // Arriving to change something (the score, the study times) opens Settings; otherwise progress comes first.
      startOn={edit ? "settings" : "progress"}
      email={accountLabel(account.email)}
      profile={profile}
      startWith={edit === "targets" ? "targets" : null}
      editStudy={edit === "study"}
    />
  );
}

type Tab = "progress" | "settings";

/** The profile: how practice is going, and the settings behind it. */
function ProfileTabs({
  startOn,
  email,
  profile,
  startWith,
  editStudy,
}: {
  startOn: Tab;
  email: string;
  profile: Profile;
  startWith: Section | null;
  editStudy: boolean;
}) {
  const [tab, setTab] = useState<Tab>(startOn);
  // Each press of Edit target remounts the settings with the score editor open.
  const [target, setTarget] = useState({ open: startWith === "targets", press: 0 });
  function editTarget() {
    setTarget((t) => ({ open: true, press: t.press + 1 }));
    setTab("settings");
  }
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">{profile.displayName.trim().split(/\s+/)[0]}</h1>
      <GoalCard profile={profile} onEdit={editTarget} />
      <div role="tablist" aria-label="Profile" className="mt-3 grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
        {(["progress", "settings"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`tab-${t}`}
            aria-selected={tab === t}
            aria-controls={`panel-${t}`}
            onClick={() => setTab(t)}
            className={cn(
              "h-11 rounded-xl font-display text-base font-semibold capitalize transition-colors",
              tab === t ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
            )}
          >
            {t}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="mt-4">
        {tab === "progress" ? (
          <ProgressSection />
        ) : (
          <SettingsForm key={target.press} email={email} profile={profile} startWith={target.open ? "targets" : null} editStudy={editStudy} />
        )}
      </div>
    </div>
  );
}

/** Level and desired score, right under the name. The score is edited in Settings. */
function GoalCard({ profile, onEdit }: { profile: Profile; onEdit: () => void }) {
  const { progress } = useAppState();
  const scores = targetsFor(profile.subjectIds, profile.subjectTargets);
  return (
    <section aria-label="Your level and desired score" className="game-card mt-3 p-4">
      <Link
        href="/levels"
        aria-label="Your level and ranks"
        className="-mx-2 block rounded-xl px-2 py-1 transition hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <LevelBar xp={progress.xp} />
      </Link>
      <div className="mt-3 flex items-center gap-2 border-t-2 pt-3">
        <Target className="size-5 shrink-0 text-primary" aria-hidden />
        <p className="min-w-0 flex-1 text-sm font-medium text-muted-foreground">Your desired JAMB score</p>
        <p className="shrink-0 font-display text-2xl font-semibold leading-none">
          {totalTarget(profile)}
          <span className="text-sm font-medium text-muted-foreground"> / {UTME_FORMAT.maxTotal}</span>
        </p>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {profile.subjectIds.map((id) => (
          <li key={id} className="flex items-center gap-2 rounded-xl bg-muted px-2.5 py-2">
            <SubjectIcon id={id} className="size-8 rounded-lg" iconClassName="size-4" />
            <span className="sr-only">{SUBJECTS.find((s) => s.id === id)?.name}</span>
            <span className="font-display text-lg font-semibold leading-none">{scores[id]}</span>
          </li>
        ))}
      </ul>
      <Button variant="outline" size="lg" className="mt-3 w-full" onClick={onEdit}>
        <Pencil className="size-4" aria-hidden /> Edit target
      </Button>
    </section>
  );
}

type Section = "name" | "subjects" | "targets";

/** Shows each setting as plain text. Tapping Edit opens just that one, so nothing is editable by accident. */
function SettingsForm({ email, profile, startWith, editStudy }: { email: string; profile: Profile; startWith: Section | null; editStudy: boolean }) {
  const router = useRouter();
  const { saveProfile, signOut } = useAppState();
  const [name, setName] = useState(profile.displayName);
  const [subjects, setSubjects] = useState(profile.subjectIds);
  const [targets, setTargets] = useState(profile.subjectTargets);
  const [open, setOpen] = useState<Record<Section, boolean>>({ name: false, subjects: false, targets: startWith === "targets" });
  const [saving, setSaving] = useState(false);

  // Arriving from the home page's score opens the targets ready to change.
  useEffect(() => {
    if (startWith === "targets") document.getElementById("targets")?.scrollIntoView({ block: "start" });
  }, [startWith]);

  const subjectsValid = isValidSubjectSelection(subjects);
  const valid = name.trim().length >= 2 && subjectsValid;
  const savedTargets = targetsFor(profile.subjectIds, profile.subjectTargets);
  const draftTargets = targetsFor(subjectsValid ? subjects : profile.subjectIds, targets);
  const dirty =
    name.trim() !== profile.displayName ||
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
      await saveProfile({ displayName: name.trim(), subjectIds: subjects, subjectTargets: targetsFor(subjects, targets) });
      setOpen({ name: false, subjects: false, targets: false });
      toast.success("Profile saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">

      <section className="game-card p-4" aria-labelledby="name-title">
        <SectionHeader id="name-title" title="Display name" editing={open.name} onToggle={() => toggle("name")} />
        {open.name ? (
          <div className="mt-2 space-y-1.5">
            <Label htmlFor="name" className="sr-only">
              Display name
            </Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoFocus className="h-12 text-base" />
          </div>
        ) : (
          <p className="mt-1 break-words font-medium">{profile.displayName}</p>
        )}
      </section>

      <section className="game-card p-4" aria-labelledby="subjects-title">
        <SectionHeader id="subjects-title" title="Subjects" editing={open.subjects} onToggle={() => toggle("subjects")} />
        {open.subjects ? (
          <div className="mt-2">
            <SubjectPicker value={subjects} onChange={setSubjects} />
          </div>
        ) : (
          <ul className="mt-2 space-y-2">
            {profile.subjectIds.map((id) => (
              <li key={id} className="flex items-center gap-3">
                <SubjectIcon id={id} className="size-9" />
                <span className="min-w-0 font-medium leading-tight">{SUBJECTS.find((s) => s.id === id)?.name}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {open.targets ? (
        <section id="targets" className="game-card scroll-mt-20 p-4" aria-labelledby="targets-title">
          <SectionHeader id="targets-title" title="Desired JAMB score" editing onToggle={() => toggle("targets")} />
          <div className="mt-2">
            <p className="mb-3 text-sm text-muted-foreground">Your goals, not a prediction.</p>
            <SubjectTargets subjectIds={subjectsValid ? subjects : profile.subjectIds} value={targets} onChange={setTargets} />
          </div>
        </section>
      ) : null}

      <Link href="/upgrade" className="game-card game-tap flex items-center gap-3 p-4">
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold">Premium</span>
          <span className="block text-sm text-muted-foreground">
            <PriceText />
          </span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-primary">View</span>
      </Link>

      <StudyTimes startEditing={editStudy} />

      <Link href="/invite" className="game-card game-tap flex items-center gap-3 p-4">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold-ink">
          <Gift className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium leading-tight">Invite and earn</span>
          <span className="block text-sm text-muted-foreground">Points for airtime and data</span>
        </span>
        <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
      </Link>
      <DeviceSettings />

      <section className="game-card flex items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Signed in as</p>
          <p className="truncate text-sm font-semibold">{email}</p>
        </div>
        <Button
          variant="outline"
          size="lg"
          onClick={async () => {
            await signOut();
            router.push("/");
          }}
        >
          Sign out
        </Button>
      </section>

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

function SectionHeader({ id, title, editing, onToggle }: { id: string; title: string; editing: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <h2 id={id} className="min-w-0 flex-1 text-lg font-semibold">
        {title}
      </h2>
      <button
        type="button"
        onClick={onToggle}
        aria-label={`${editing ? "Cancel editing" : "Edit"} ${title}`}
        className={cn(
          "-mr-2 inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-muted",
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
    </div>
  );
}
