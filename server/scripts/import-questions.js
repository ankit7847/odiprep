// Adds every .xlsx in server/data/questions to the question bank as PUBLISHED.
// Questions already in the bank are skipped, so running it again is safe.
// Run (from the server folder):  npm run import
//   or a single file:            npm run import -- data/questions/DQ-History.xlsx
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { Exam, Subject, Topic, Question, User } = require("../src/models");
const { readRows, rowsToQuestions, dupKey } = require("../src/utils/questionSheet");

async function lookups() {
  const [exams, subjects, topics] = await Promise.all([
    Exam.find().select("slug").lean(),
    Subject.find().select("slug").lean(),
    Topic.find().select("slug subject").lean(),
  ]);
  const subjectSlugById = new Map(subjects.map((s) => [String(s._id), s.slug]));
  return {
    exams: new Map(exams.map((e) => [e.slug, e._id])),
    subjects: new Map(subjects.map((s) => [s.slug, s._id])),
    topics: new Map(topics.map((t) => [`${subjectSlugById.get(String(t.subject))}/${t.slug}`, t._id])),
  };
}

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const dir = path.join(__dirname, "..", "data", "questions");
  const files = process.argv.slice(2).length
    ? process.argv.slice(2)
    : fs.readdirSync(dir).filter((f) => f.endsWith(".xlsx")).sort().map((f) => path.join(dir, f));

  const look = await lookups();
  const admin = await User.findOne({ role: "admin" }).select("_id").lean();
  const existing = await Question.find({ status: { $ne: "archived" } }).select("exam source year text").lean();
  const seen = new Set(existing.map(dupKey));
  let added = 0;

  for (const file of files) {
    const { docs, errors } = rowsToQuestions(readRows(fs.readFileSync(file)), look);
    const fresh = docs.filter(({ doc }) => {
      const k = dupKey(doc);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    if (fresh.length) {
      const uploadBatch = `import-${new Date().toISOString().slice(0, 10)}-${path.basename(file, ".xlsx")}`;
      await Question.insertMany(fresh.map(({ doc }) => ({ ...doc, status: "published", uploadBatch, createdBy: admin?._id })));
    }
    added += fresh.length;
    console.log(`${path.basename(file).padEnd(40)} added ${String(fresh.length).padStart(3)}  skipped ${docs.length - fresh.length}  errors ${errors.length}`);
    if (errors.length) console.log(`   first error: row ${errors[0].row}: ${errors[0].message}`);
  }
  console.log(`\nDone. ${added} new questions published.`);
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
