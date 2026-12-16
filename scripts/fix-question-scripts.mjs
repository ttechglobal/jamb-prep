// Applies the approved superscript and subscript fixes in data/imports/fixes/.
//
//   node --env-file=.env.local scripts/fix-question-scripts.mjs           check only, reads the database
//   node --env-file=.env.local scripts/fix-question-scripts.mjs --apply   write, in one transaction
//
// A field is written only if it still holds exactly the "before" value in the list, so an
// edit made since the list was built is never overwritten. Safe to run twice.
import fs from "node:fs";
import postgres from "postgres";

const FILE = "data/imports/fixes/question-script-fixes.json";
const APPLY = process.argv.includes("--apply");
const TABLES = {
  instruction: ["questions", "id"],
  stem: ["questions", "id"],
  options: ["questions", "id"],
  hint: ["question_solutions", "question_id"],
  solution: ["question_solutions", "question_id"],
};

export async function applyFixes(sql, fixes, apply) {
  const tally = { toChange: 0, alreadyDone: 0, changedSince: [] };
  await sql.begin(apply ? "" : "read only", async (tx) => {
    for (const fix of fixes) {
      for (const [field, { before, after }] of Object.entries(fix.fields)) {
        const [table, key] = TABLES[field];
        const [row] = await tx.unsafe(
          `select ${field} = $2::text::jsonb as is_before, ${field} = $3::text::jsonb as is_after from public.${table} where ${key} = $1`,
          [fix.id, JSON.stringify(before), JSON.stringify(after)],
        );
        if (row?.is_after) tally.alreadyDone += 1;
        else if (!row?.is_before) tally.changedSince.push(`${fix.ref} ${field}`);
        else {
          tally.toChange += 1;
          if (apply) await tx.unsafe(`update public.${table} set ${field} = $2::text::jsonb where ${key} = $1`, [fix.id, JSON.stringify(after)]);
        }
      }
    }
  });
  return tally;
}

if (process.argv[1]?.endsWith("fix-question-scripts.mjs")) {
  const fixes = JSON.parse(fs.readFileSync(FILE, "utf8"));
  const sql = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false, onnotice: () => {} });
  const { toChange, alreadyDone, changedSince } = await applyFixes(sql, fixes, APPLY);
  await sql.end();
  console.log(`${fixes.length} questions in the list. Fields ${APPLY ? "written" : "to write"}: ${toChange}. Already done: ${alreadyDone}. Skipped because they changed since the list was built: ${changedSince.length}.`);
  for (const line of changedSince) console.log(" -", line);
  if (!APPLY) console.log("Check only. Nothing was written. Add --apply to write.");
}
