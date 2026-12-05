import { AdminPage } from "@/components/admin/gate";
import { QuestionTabs } from "@/components/admin/question-tabs";
import { adminDb } from "@/lib/admin/auth";
import { CURRENT_SET_TEXTS, MYQUEST_SUBJECTS } from "@/lib/myquest/subjects";
import { ImportFlow } from "./import-flow";

export default function ImportPage() {
  return (
    <AdminPage>
      <ImportData />
    </AdminPage>
  );
}

async function ImportData() {
  // Our own subject list, not MyQuest's. Only subjects MyQuest can supply are offered.
  const { data } = await adminDb().from("subjects").select("id, name, sort_order").in("id", Object.values(MYQUEST_SUBJECTS)).order("sort_order");
  // A set text sits straight after the subject it belongs to.
  const options = (data ?? []).flatMap((s) => [
    { id: s.id, name: s.name },
    ...CURRENT_SET_TEXTS.filter((t) => t.subjectId === s.id).map((t) => ({ id: t.key, name: `${t.title} (set text, counts under ${s.name})` })),
  ]);
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold">Questions</h1>
      <QuestionTabs current="/admin/questions/import" />
      <p className="text-sm text-muted-foreground">Pick a subject, fetch one paper, check it adds up, and review what would be imported before anything touches the bank.</p>
      <ImportFlow subjects={options} />
    </div>
  );
}
