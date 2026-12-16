// The private test build of the phone app, served at /mobile-test. Changes take effect at once, with no deploy.
//   npm run app:test -- upload ../jambprep_mobile_desktop/release/jamb-prep-1.5.0.apk   replaces the build
//   npm run app:test -- off                                                              takes it down
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "app-test";
const [command, path] = process.argv.slice(2);
if (!(command === "off" || (command === "upload" && path?.endsWith(".apk")))) {
  console.log("Use: upload <file.apk> | off");
  process.exit(1);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

if (!must(await db.storage.listBuckets()).some((b) => b.name === BUCKET)) must(await db.storage.createBucket(BUCKET, { public: false }));
const storage = db.storage.from(BUCKET);
const old = must(await storage.list()).map((f) => f.name);
const file = command === "upload" ? basename(path) : null;

// The new build goes up before the old one is removed, so a failed upload leaves the page as it was.
if (file) must(await storage.upload(file, readFileSync(path), { upsert: true, contentType: "application/vnd.android.package-archive" }));
const gone = old.filter((name) => name !== file);
if (gone.length) must(await storage.remove(gone));
console.log(file ? `Uploaded ${file}.` : "The test build is taken down.");
