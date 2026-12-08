// Loads the novel's chapter notes into the database from the shared design folder, which is kept out of public
// repositories. Run: npm run novel:publish            (checks the files, changes nothing)
//                    npm run novel:publish -- --apply (writes them)
// A folder other than ../jambprep-design/reading-text/chapters can be given with --from <path>.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

const args = process.argv.slice(2);
const from = args.includes("--from") ? args[args.indexOf("--from") + 1] : "../jambprep-design/reading-text/chapters";

const text = (v) => typeof v === "string" && v.trim().length > 0;
const list = (v, ok) => Array.isArray(v) && v.length > 0 && v.every(ok);

function problems({ number, content: c }) {
  const bad = [];
  if (!Number.isInteger(number)) bad.push("number");
  if (!list(c?.story, (s) => text(s.heading) && text(s.text))) bad.push("story");
  if (!list(c?.points, text)) bad.push("points");
  if (!list(c?.who, (w) => text(w.name) && text(w.what))) bad.push("who");
  if (!text(c?.lesson)) bad.push("lesson");
  if (c?.sayings !== undefined && !list(c.sayings, (s) => text(s.who) && text(s.said))) bad.push("sayings");
  const question = (q) =>
    text(q.question) && list(q.options, text) && new Set(q.options).size === 4 && q.options.length === 4 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4 && text(q.why);
  if (!list(c?.questions, question)) bad.push("questions");
  return bad;
}

const chapters = readdirSync(from)
  .filter((f) => /^chapter-\d+\.json$/.test(f))
  .sort()
  .map((f) => ({ file: f, ...JSON.parse(readFileSync(join(from, f), "utf8")) }));

const invalid = chapters.filter((c) => problems(c).length);
for (const c of invalid) console.error(`${c.file}: check ${problems(c).join(", ")}`);
if (invalid.length || !chapters.length) {
  console.error(chapters.length ? "Nothing written." : `No chapter files in ${from}`);
  process.exit(1);
}
console.log(`Ready: chapters ${chapters.map((c) => c.number).join(", ")}`);

if (args.includes("--apply")) {
  const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false });
  try {
    await sql.begin(async (tx) => {
      for (const c of chapters) {
        const done = await tx`update public.novel_chapters set content = ${tx.json(c.content)}, updated_at = now() where number = ${c.number}`;
        if (done.count !== 1) throw new Error(`No chapter ${c.number} in the database`);
      }
    });
    console.log("Written.");
  } finally {
    await sql.end();
  }
} else {
  console.log("Checked only. Add --apply to write them.");
}
