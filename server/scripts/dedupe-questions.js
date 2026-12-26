// Archives duplicate questions (same exam + source + year + text), keeping the oldest copy.
// Archived questions disappear from practice, daily quiz and counts, but old results stay intact.
// Run: node scripts/dedupe-questions.js            (shows what it would do)
//      node scripts/dedupe-questions.js --apply    (archives the duplicates)
require("dotenv").config();
const mongoose = require("mongoose");
const { Question } = require("../src/models");
const { dupKey } = require("../src/utils/questionSheet");

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const apply = process.argv.includes("--apply");
  const all = await Question.find({ status: { $ne: "archived" } })
    .sort({ createdAt: 1 })
    .select("exam source year text")
    .lean();

  const first = new Map();
  const dupes = [];
  for (const q of all) {
    const k = dupKey(q);
    if (first.has(k)) dupes.push(q._id);
    else first.set(k, q._id);
  }

  console.log(`Questions checked: ${all.length}`);
  console.log(`Duplicates found:  ${dupes.length}`);
  if (dupes.length && apply) {
    const r = await Question.updateMany({ _id: { $in: dupes } }, { $set: { status: "archived" } });
    console.log(`Archived:          ${r.modifiedCount}`);
  } else if (dupes.length) {
    console.log("Nothing changed. Run again with --apply to archive them.");
  }
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
