// Makes a community quiz or mock from a small JSON file. Two steps, so a person checks the questions first:
//   npm run quiz:create -- path/to/week-01.json             picks questions and writes a preview. Changes nothing.
//   npm run quiz:create -- path/to/week-01.json --publish   saves exactly the previewed quiz to the database.
// File shape:
//   { "code": "WEEK01", "kind": "weekly", "title": "...", "week": 1, "opensAt": "2026-12-12T08:00:00+01:00",
//     "closesAt": "2026-12-13T20:00:00+01:00", "secondsPerQuestion": 60, "maxSubjects": 4, "reveal": "after_close",
//     "sections": [{ "subject": "physics", "topics": ["Motion"], "count": 8 },
//                  { "subject": "english", "subtopics": ["Synonyms"], "count": 10 }],
//     "passage": { "title": "...", "paragraphs": ["..."], "questions": [{ "question": "...", "options": [...], "answer": "A", "why": "..." }] },
//     "own": [{ "subject": "physics", "question": "Text, with $formulas$", "options": ["a","b","c","d"], "answer": "B", "why": "..." }] }
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import postgres from "postgres";

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error("Give the quiz file: npm run quiz:create -- path/to/quiz.json [--publish]");
  process.exit(1);
}
const spec = JSON.parse(readFileSync(file, "utf8"));
const base = file.replace(/\.json$/, "");
const picksFile = `${base}.picked.json`;
const previewFile = `${base}.preview.md`;
const publish = flag === "--publish";

const inline = (text) =>
  String(text)
    .split(/\$([^$]+)\$/)
    .map((part, i) => (i % 2 ? { math: part } : { text: part }))
    .filter((p) => p.math || p.text);
const para = (text) => [{ type: "paragraph", content: inline(text) }];

const words = (content) => content.map((p) => p.text ?? `$${p.math}$`).join("");
const plain = (blocks) =>
  (blocks ?? []).map((b) => (b.content ? words(b.content) : b.tex ? `$${b.tex}$` : `[${b.type}: see it in the app]`)).join(" ");

function ownQuestion(q, i) {
  if (!Array.isArray(q.options) || q.options.length !== 4 || !["A", "B", "C", "D"].includes(q.answer) || !q.question || !q.subject) {
    throw new Error(`own question ${i + 1} needs subject, question, four options and an answer A to D`);
  }
  return {
    subject: q.subject,
    source: null,
    correct: q.answer,
    solution: q.why ? { answer: para(q.why) } : null,
    question: { id: `own-${i + 1}`, subjectId: q.subject, stem: para(q.question), options: q.options.map((o, n) => ({ key: "ABCD"[n], blocks: para(o) })) },
  };
}

const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
try {
  if (publish) {
    if (!existsSync(picksFile)) throw new Error("Run without --publish first, and read the preview.");
    const { items, specText } = JSON.parse(readFileSync(picksFile, "utf8"));
    if (specText !== JSON.stringify(spec)) throw new Error("The quiz file changed since the preview. Run the preview again.");
    await sql.begin(async (tx) => {
      const [{ id }] = await tx`
        insert into public.quizzes (code, kind, title, week, opens_at, closes_at, seconds_per_question, max_subjects, reveal)
        values (${spec.code}, ${spec.kind}, ${spec.title}, ${spec.week ?? null}, ${spec.opensAt}, ${spec.closesAt},
          ${spec.secondsPerQuestion ?? 60}, ${spec.maxSubjects ?? 4}, ${spec.reveal ?? "after_close"})
        returning id`;
      for (const [i, x] of items.entries()) {
        await tx`
          insert into public.quiz_questions (quiz_id, position, subject_id, question, correct_option, solution, source_question_id)
          values (${id}, ${i + 1}, ${x.subject}, ${tx.json(x.question)}, ${x.correct}, ${x.solution ? tx.json(x.solution) : null}, ${x.source})`;
      }
    });
    console.log(`Published ${spec.code} with ${items.length} questions. Link: /quiz/${spec.code}`);
  } else {
    const items = [];
    const notes = [];
    await sql.begin("read only", async (tx) => {
      const [{ live }] = await tx`select to_regclass('public.quiz_questions') is not null as live`;
      for (const s of spec.sections ?? []) {
        const names = s.subtopics ?? s.topics;
        const used = items.map((x) => x.source);
        // public_question is private to the database owner, which is who this script connects as.
        const rows = await tx`
          select q.id, private.public_question(q) as question, a.correct_option, a.solution
          from public.questions q
          join public.question_solutions a on a.question_id = q.id
          left join public.topics t on t.id = q.topic_id
          left join public.subtopics st on st.id = q.subtopic_id
          where q.subject_id = ${s.subject} and q.status = 'published'
            and ${s.subtopics ? tx`st.name` : tx`t.name`} in ${tx(names)}
            and q.id <> all (${used}::uuid[])
            ${live ? tx`and not exists (select 1 from public.quiz_questions p where p.source_question_id = q.id)` : tx``}
          order by (q.year >= 2016) desc nulls last, random()
          limit ${s.count}`;
        if (rows.length < s.count) notes.push(`${s.subject} (${names.join(", ")}): asked for ${s.count}, found ${rows.length}.`);
        for (const r of rows) items.push({ subject: s.subject, source: r.id, correct: r.correct_option, solution: r.solution, question: r.question });
      }
    });
    // A comprehension or cloze passage: its questions share one text.
    const p = spec.passage;
    if (p) {
      const context = { id: `passage-${spec.code}`, kind: "passage", title: p.title, blocks: p.paragraphs.flatMap(para), credit: null };
      for (const [i, x] of p.questions.entries()) {
        const item = ownQuestion({ ...x, subject: p.subject ?? "english" }, i);
        item.question = { ...item.question, id: `passage-${i + 1}`, context };
        items.push(item);
      }
    }
    items.push(...(spec.own ?? []).map(ownQuestion));
    if (!items.length) throw new Error("No questions were picked. Check the subject and topic names.");
    items.sort((a, b) => a.subject.localeCompare(b.subject));
    writeFileSync(picksFile, JSON.stringify({ specText: JSON.stringify(spec), items }));
    const md = [
      `# ${spec.title} (${spec.code})`,
      "",
      "Check every question and key before publishing. To change anything, edit the quiz file and preview again.",
      "",
      ...notes.map((n) => `> ${n}`),
      "",
      ...items.flatMap((x, i) => [
        `## ${i + 1}. ${x.subject}${x.source ? "" : " (own question)"}`,
        "",
        ...(x.question.context ? [`*Has a passage or figure: ${x.question.context.title ?? x.question.context.kind}*`, ""] : []),
        plain(x.question.stem),
        "",
        ...x.question.options.map((o) => `- ${o.key}. ${plain(o.blocks)}${o.key === x.correct ? " **(key)**" : ""}`),
        "",
      ]),
    ];
    writeFileSync(previewFile, md.join("\n"));
    console.log(`${items.length} questions picked. Read ${previewFile}, then add --publish.`);
    for (const n of notes) console.log(" -", n);
  }
} finally {
  await sql.end();
}
