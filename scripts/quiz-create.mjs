// Makes a community quiz or mock from a small JSON file. Two steps, so a person checks the questions first:
//   npm run quiz:create -- path/to/week-01.json             picks questions and writes a preview. Changes nothing.
//   npm run quiz:create -- path/to/week-01.json --publish   saves exactly the previewed quiz to the database.
// File shape:
//   { "code": "WEEK01", "kind": "weekly", "title": "...", "week": 1, "opensAt": "2026-12-12T08:00:00+01:00",
//     "closesAt": "2026-12-13T20:00:00+01:00", "secondsPerQuestion": 60, "maxSubjects": 4, "reveal": "after_close", "openToAll": false, "premiumOnly": false,
//     "sections": [{ "subject": "physics", "topics": ["Motion"], "count": 8 },
//                  { "subject": "english", "subtopics": ["Synonyms"], "count": 10 }],
//     "passage": { "title": "...", "paragraphs": ["..."], "questions": [{ "question": "...", "options": [...], "answer": "A", "why": "..." }] },
//     "own": [{ "subject": "physics", "question": "Text, with $formulas$", "options": ["a","b","c","d"], "answer": "B", "why": "..." }] }
// Also: "passages": [ ...several of "passage" ]; a section may be { "subject": "physics", "count": 40, "frequent": true }
// (every topic, the most asked ones getting more) or { "subject": "english", "novel": 10 } (from the set novel);
// "drop": [ids] leaves bank questions out and draws others; "fix": { id: { "correct": "C", "why": "..." } }.
// Hand-picked papers: { "subject": "physics", "ids": [bank ids] } and { "subject": "english", "novelIds": ["c01-10"] } take
// exactly those questions (still never one used before), and "shuffle": true mixes each subject's order.
// The same file always draws the same questions, and a question used in an earlier quiz or mock is never drawn again.
import { createHash } from "node:crypto";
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
// From January a student without Premium gets one monthly mock free (supabase/migrations/20261227000001). A monthly
// mock must say in its file whether it counts, so a forgotten line can never give every mock away.
if (spec.kind === "mock" && spec.openToAll && spec.oneFree === undefined) {
  console.error('A monthly mock must say "oneFree": true (January onwards) or false (December) in its file.');
  process.exit(1);
}

const inline = (text) =>
  String(text)
    .split(/\$([^$]+)\$/)
    .map((part, i) => (i % 2 ? { math: part } : { text: part }))
    .filter((p) => p.math || p.text);
const para = (text) => [{ type: "paragraph", content: inline(text) }];

// The preview keeps raised and lowered text, so x² never reads as x2. Text with no Unicode form stays in <sup> or <sub>.
const RAISED = Object.fromEntries([..."0123456789+-−=()nx"].map((c, i) => [c, [..."⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁼⁽⁾ⁿˣ"][i]]));
const LOWERED = Object.fromEntries([..."0123456789+-−=()n"].map((c, i) => [c, [..."₀₁₂₃₄₅₆₇₈₉₊₋₋₌₍₎ₙ"][i]]));
function word(p) {
  if (p.text === undefined) return `$${p.math}$`;
  const tag = p.marks?.includes("superscript") ? "sup" : p.marks?.includes("subscript") ? "sub" : null;
  if (!tag) return p.text;
  const map = tag === "sup" ? RAISED : LOWERED;
  const chars = [...p.text].filter((c) => c !== " ");
  return chars.every((c) => map[c]) ? chars.map((c) => map[c]).join("") : `<${tag}>${p.text}</${tag}>`;
}
const words = (content) => content.map(word).join("");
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

function novelItem(subject, r) {
  const item = ownQuestion({ subject, question: r.question, options: r.options, answer: "ABCD"[r.answer], why: r.why }, 0);
  item.ref = r.id;
  item.question = { ...item.question, id: `novel-${r.id}`, topicName: "Reading Text: Wounds to Wings" };
  return item;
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
      // A monthly mock: anyone may sit it, and it is scored out of 400.
      if (spec.openToAll) await tx`update public.quizzes set open_to_all = true, one_free = ${spec.oneFree === true} where id = ${id}`;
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
      // Anything sat before, by its content, so another year's copy of the same question is not drawn either.
      const usedRows = live
        ? await tx`
            select q.content_hash as hash, p.question ->> 'id' as ref
            from public.quiz_questions p
            join public.quizzes z on z.id = p.quiz_id
            left join public.questions q on q.id = p.source_question_id
            where z.code <> ${spec.code}`
        : [];
      const usedHashes = usedRows.map((r) => r.hash).filter(Boolean);
      const usedRefs = usedRows.map((r) => r.ref).filter(Boolean);
      const dropped = spec.drop ?? [];

      // The most asked topics get the most questions: the bank keeps one row per exam year, so rows count asking.
      const shares = async (subject, count) => {
        const topics = await tx`
          select t.name, count(*)::int as n
          from public.questions q join public.topics t on t.id = q.topic_id
          where q.subject_id = ${subject} and q.status = 'published' and t.active
          group by t.name order by n desc, t.name`;
        const all = topics.reduce((sum, t) => sum + t.n, 0);
        const exact = topics.map((t) => ({ name: t.name, share: (count * t.n) / all }));
        const out = exact.map((t) => ({ name: t.name, count: Math.floor(t.share), rest: t.share % 1 }));
        let left = count - out.reduce((sum, t) => sum + t.count, 0);
        for (const t of [...out].sort((a, b) => b.rest - a.rest)) if (left-- > 0) t.count++;
        return out.filter((t) => t.count);
      };

      const draw = async (subject, names, subtopics, count, needsContext) => {
        const taken = items.map((x) => x.source).filter(Boolean);
        // public_question is private to the database owner, which is who this script connects as.
        const rows = await tx`
          select q.id, private.public_question(q) as question, a.correct_option, a.solution
          from (
            select distinct on (q.content_hash) q.*
            from public.questions q
            left join public.topics t on t.id = q.topic_id
            left join public.subtopics st on st.id = q.subtopic_id
            where q.subject_id = ${subject} and q.status = 'published'
              and ${subtopics ? tx`st.name` : tx`t.name`} in ${tx(names)}
              and q.content_hash <> all (${usedHashes}::text[])
              and q.id <> all (${[...taken, ...dropped]}::uuid[])
              and ${needsContext ? tx`q.context_id is not null` : tx`true`}
            order by q.content_hash, q.year desc nulls last
          ) q
          join public.question_solutions a on a.question_id = q.id
          order by (q.year >= 2016) desc nulls last, md5(q.id::text || ${spec.code})
          limit ${count}`;
        for (const r of rows) items.push({ subject, source: r.id, correct: r.correct_option, solution: r.solution, question: r.question });
        return rows.length;
      };

      for (const s of spec.sections ?? []) {
        if (s.ids) {
          const rows = await tx`
            select q.id, q.content_hash, private.public_question(q) as question, a.correct_option, a.solution
            from public.questions q join public.question_solutions a on a.question_id = q.id
            where q.id = any (${s.ids}::uuid[]) and q.subject_id = ${s.subject} and q.status = 'published'`;
          for (const id of s.ids) {
            const r = rows.find((x) => x.id === id);
            if (!r || usedHashes.includes(r.content_hash)) notes.push(`${s.subject}: ${id} is missing or was used before.`);
            else items.push({ subject: s.subject, source: r.id, correct: r.correct_option, solution: r.solution, question: r.question });
          }
          continue;
        }
        if (s.novelIds) {
          const rows = await tx`select * from public.novel_questions where id = any (${s.novelIds}::text[])`;
          for (const id of s.novelIds) {
            const r = rows.find((x) => x.id === id);
            if (!r || usedRefs.includes(`novel-${id}`)) notes.push(`novel: ${id} is missing or was used before.`);
            else items.push(novelItem(s.subject, r));
          }
          continue;
        }
        if (s.novel) {
          // One chapter each before any chapter gives a second.
          const rows = await tx`
            select * from (
              select n.*, row_number() over (partition by n.chapter order by md5(n.id || ${spec.code})) as turn
              from public.novel_questions n
              where ('novel-' || n.id) <> all (${usedRefs}::text[]) and n.id <> all (${dropped}::text[])
            ) r
            order by r.turn, md5(r.id || ${spec.code})
            limit ${s.novel}`;
          if (rows.length < s.novel) notes.push(`novel: asked for ${s.novel}, found ${rows.length}.`);
          for (const r of rows) items.push(novelItem(s.subject, r));
          continue;
        }
        const parts = s.frequent ? await shares(s.subject, s.count) : [{ names: s.subtopics ?? s.topics, count: s.count }];
        let found = 0;
        for (const p of parts) found += await draw(s.subject, p.names ?? [p.name], !!s.subtopics, p.count, s.needsContext);
        if (found < s.count) notes.push(`${s.subject}: asked for ${s.count}, found ${found}.`);
      }
    });
    // A comprehension or cloze passage: its questions share one text.
    for (const [n, p] of [...(spec.passage ? [spec.passage] : []), ...(spec.passages ?? [])].entries()) {
      const context = { id: `passage-${spec.code}-${n}`, kind: "passage", title: p.title, blocks: p.paragraphs.flatMap(para), credit: null };
      for (const [i, x] of p.questions.entries()) {
        const item = ownQuestion({ ...x, subject: p.subject ?? "english" }, i);
        item.question = { ...item.question, id: `passage-${n}-${i + 1}`, context, topicName: p.topicName ?? null };
        items.push(item);
      }
    }
    items.push(...(spec.own ?? []).map(ownQuestion));
    for (const item of items) {
      const f = spec.fix?.[item.source ?? item.ref];
      if (!f) continue;
      if (f.correct) item.correct = f.correct;
      if (f.why) item.solution = { answer: para(f.why) };
    }
    if (!items.length) throw new Error("No questions were picked. Check the subject and topic names.");
    // Questions on one passage stay together and lead their subject; with "shuffle" the rest are mixed.
    const place = (x) =>
      x.question.context || x.ref || !spec.shuffle ? "" : createHash("md5").update(spec.code + plain(x.question.stem)).digest("hex");
    items.sort((a, b) => a.subject.localeCompare(b.subject) || place(a).localeCompare(place(b)));
    // Each own question needs its own id.
    items.forEach((x, i) => {
      if (x.question.id.startsWith("own-")) x.question = { ...x.question, id: `own-${spec.code}-${i + 1}` };
    });
    writeFileSync(picksFile, JSON.stringify({ specText: JSON.stringify(spec), items }));
    const md = [
      `# ${spec.title} (${spec.code})`,
      "",
      "Check every question and key before publishing. To change anything, edit the quiz file and preview again.",
      "",
      ...notes.map((n) => `> ${n}`),
      "",
      ...items.flatMap((x, i) => [
        `## ${i + 1}. ${x.subject} ${x.source ?? x.ref ?? "(own question)"}`,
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
