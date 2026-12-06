"use client";

import { Clock } from "lucide-react";
import { useState } from "react";
import { SubjectIcon } from "@/components/game/game-ui";
import { ChoiceChips } from "@/components/practice/choice-chips";
import { SetupShell } from "@/components/practice/setup-shell";
import { usePremium } from "@/hooks/use-premium";
import { useStartSession } from "@/hooks/use-start-session";
import { FREE_TOPIC_LIMIT } from "@/lib/free-access";
import { useAppState } from "@/lib/app-state";
import { TIMED_PRESETS } from "@/lib/exam-format";
import { timedPractice } from "@/lib/engine/presets";
import { SUBJECTS } from "@/lib/catalog";

export default function TimedSetupPage() {
  const { profile } = useAppState();
  const { start, starting } = useStartSession();
  const premium = usePremium();
  const subjects = profile ? SUBJECTS.filter((s) => profile.subjectIds.includes(s.id)) : SUBJECTS;

  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [count, setCount] = useState<number>(TIMED_PRESETS.defaultCount);
  const [secondsEach, setSecondsEach] = useState<number>(TIMED_PRESETS.defaultSecondsEach);
  const totalMin = Math.ceil((count * secondsEach) / 60);

  return (
    <SetupShell
      title="Timed Practice"
      badge={<span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-flame-soft text-flame"><Clock className="size-7" strokeWidth={2.4} aria-hidden /></span>}
      description="Train your speed: set the time for each question. Answers and explanations are shown at the end."
      canStart={!!subjectId}
      starting={starting}
      onStart={() => subjectId && start(timedPractice(subjectId, count, secondsEach))}
      startLabel={subjectId ? `Start · ${count} questions, ${secondsEach}s each` : "Choose a subject"}
      footerNote={`${totalMin} min in all. In the real UTME you get about 40s per question.${premium ? "" : ` Free accounts draw from the first ${FREE_TOPIC_LIMIT} topics of each subject.`}`}
    >
      <ChoiceChips
        label="Subject"
        columns="list"
        value={subjectId}
        onChange={setSubjectId}
        choices={subjects.map((s) => ({ value: s.id, label: s.name, icon: <SubjectIcon id={s.id} /> }))}
      />
      <ChoiceChips
        label="Questions"
        value={count}
        onChange={setCount}
        choices={TIMED_PRESETS.counts.map((n) => ({ value: n, label: String(n) }))}
      />
      <ChoiceChips
        label="Time per question"
        value={secondsEach}
        onChange={setSecondsEach}
        choices={TIMED_PRESETS.secondsEach.map((n) => ({ value: n, label: `${n}s` }))}
      />
    </SetupShell>
  );
}
