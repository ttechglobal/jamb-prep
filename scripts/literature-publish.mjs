// Loads the literature set texts' notes and questions into the database from the shared design folder.
// Run: npm run literature:publish            (checks the files, changes nothing)
//      npm run literature:publish -- --apply (writes them)
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

const from = "../jambprep-design/literature-texts";
const text = (v) => typeof v === "string" && v.trim().length > 0;
const hash = (s) => createHash("sha256").update(s).digest("hex");

const bad = [];
// Files hold the right answer and three wrong ones. The order is mixed here, the same way on every run.
function question(q, where) {
  const all = [q.right, ...(q.wrong ?? [])];
  if (!text(q.q) || !text(q.why) || all.length !== 4 || !all.every(text) || new Set(all).size !== 4) bad.push(`${where}: ${q.q}`);
  const options = [...all].sort((a, b) => hash(q.q + a).localeCompare(hash(q.q + b)));
  return { question: q.q, extract: q.extract ?? null, options, answer: options.indexOf(q.right), why: q.why, past: q.past ?? null };
}

const parts = [];
const questions = [];
for (const slug of readdirSync(from, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  for (const file of readdirSync(join(from, slug)).filter((f) => /^part-\d+\.json$/.test(f)).sort()) {
    const where = `${slug}/${file}`;
    const p = JSON.parse(readFileSync(join(from, slug, file), "utf8"));
    if (!Number.isInteger(p.part) || !text(p.title) || !p.content?.story?.length || !p.content?.points?.length) bad.push(`${where}: notes`);
    parts.push({ text_slug: slug, part: p.part, title: p.title, content: p.content, checks: p.checks.map((q) => question(q, where)) });
    for (const q of p.bank) {
      const made = question(q, where);
      questions.push({ id: hash(`${slug}|${p.part}|${q.q}|${q.extract ?? ""}`).slice(0, 16), text_slug: slug, part: p.part, ...made });
    }
  }
}

if (new Set(questions.map((q) => q.id)).size !== questions.length) bad.push("a bank question is repeated");
if (bad.length || !parts.length) {
  console.error(bad.length ? `Check: ${bad.join("\n")}\nNothing written.` : `No texts in ${from}`);
  process.exit(1);
}
console.log(`Ready: ${parts.length} parts, ${questions.length} practice questions`);

if (process.argv.includes("--apply")) {
  const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false });
  try {
    await sql.begin(async (tx) => {
      // The files are the whole content, so what is taken out of them leaves the database too.
      await tx`delete from public.literature_questions`;
      await tx`delete from public.literature_parts`;
      await tx`insert into public.literature_parts ${tx(parts.map((p) => ({ ...p, content: tx.json(p.content), checks: tx.json(p.checks) })))}`;
      await tx`insert into public.literature_questions ${tx(questions.map((q) => ({ ...q, options: tx.json(q.options) })))}`;
    });
    console.log("Written.");
  } finally {
    await sql.end();
  }
} else {
  console.log("Checked only. Add --apply to write them.");
}
