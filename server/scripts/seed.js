// Seeds starter data: Odisha exams, subjects, topics, and one admin user.
// Run: npm run seed   (safe to run again — it upserts by slug/email)
require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { Exam, Subject, Topic, User } = require("../src/models");

const exams = [
  { name: "OSSSC RI", slug: "osssc-ri", board: "OSSSC", order: 1 },
  { name: "OSSC CGL", slug: "ossc-cgl", board: "OSSC", order: 2 },
  { name: "OPSC OCS", slug: "opsc-ocs", board: "OPSC", order: 3 },
  { name: "OTET", slug: "otet", board: "BSE Odisha", order: 4 },
  { name: "OSSTET", slug: "osstet", board: "BSE Odisha", order: 5 },
  { name: "B.Ed Entrance", slug: "bed-entrance", board: "Higher Education, Odisha", order: 0 }, // shown first (exam season),
];

const subjects = {
  "odisha-gk": { en: "Odisha GK", od: "ଓଡ଼ିଶା ସାଧାରଣ ଜ୍ଞାନ", topics: ["Odisha History", "Odisha Geography", "Odisha Culture"] },
  reasoning: { en: "Reasoning", od: "ତର୍କ", topics: ["Series", "Coding-Decoding", "Blood Relations"] },
  arithmetic: { en: "Arithmetic", od: "ପାଟୀଗଣିତ", topics: ["Percentage", "Ratio", "Time and Work"] },
  english: { en: "English", od: "ଇଂରାଜୀ", topics: ["Grammar", "Vocabulary", "Comprehension"] },
  "current-affairs": { en: "Current Affairs", od: "ସାମ୍ପ୍ରତିକ ଘଟଣା", topics: ["Odisha Schemes", "National"] },
  // Section names used in OSSSC papers
  mathematics: { en: "Mathematics", od: "ଗଣିତ", topics: ["Number System", "Profit and Loss", "Mensuration"] },
  "general-studies": { en: "General Studies", od: "ସାଧାରଣ ଅଧ୍ୟୟନ", topics: ["Indian History", "Indian Polity", "Science"] },
  odia: {
    en: "Odia",
    od: "ଓଡ଼ିଆ",
    topics: [
      { name: "Karaka", od: "କାରକ" },
      { name: "Bibhakti", od: "ବିଭକ୍ତି" },
      { name: "Samasa", od: "ସମାସ" },
      { name: "Odia Dhwani", od: "ଓଡ଼ିଆ ଧ୍ୱନି" },
      { name: "Word Formation", od: "ଶବ୍ଦ ଗଠନ" },
      { name: "Syntax", od: "ବାକ୍ୟ ଗଠନ" },
      { name: "Spelling Correction", od: "ବନାନ ଶୁଦ୍ଧି" },
      { name: "Punctuation", od: "ଯତିଚିହ୍ନ" },
      { name: "Sandhi Bichhed", od: "ସନ୍ଧି ବିଚ୍ଛେଦ" },
      { name: "Rudhi and Lokabani", od: "ରୂଢ଼ି ଓ ଲୋକବାଣୀ" },
      "Grammar", // older mixed questions
      "Vocabulary",
      "Translation",
    ],
  },
  // Topic-wise practice. Topics are listed in study order; "extra: true" = beyond the B.Ed syllabus (shown last)
  // Daily quiz sections (B.Ed)
  "teaching-aptitude": {
    en: "Teaching Aptitude",
    od: "ଶିକ୍ଷଣ ଦକ୍ଷତା",
    topics: [
      "Teaching: Concept and Objectives",
      "Qualities and Responsibilities of a Teacher",
      "Teaching Methods",
      "Learner and Learning Process",
      "Educational Psychology",
      "Classroom Management",
      "Evaluation and Assessment",
      "Inclusive Education",
      "Teaching Aptitude", // mixed questions used by the daily quiz
    ],
  },
  education: { en: "Education & General Awareness", od: "ଶିକ୍ଷା ଓ ସାଧାରଣ ସଚେତନତା", topics: ["Education"] },
  history: {
    en: "History",
    od: "ଇତିହାସ",
    topics: [
      "Arrival of Europeans in India",
      "British Expansion in India",
      "Revolt of 1857",
      "Social and Religious Reform Movements",
      "Indian Struggle for Freedom",
      "Revolutionary Movements",
      "Constitutional Development under British Rule",
      "Towards Independence",
      "Governors-General and Viceroys",
      "Indian History", // mixed questions used by the daily quiz
    ],
  },
  economics: { en: "Economics", od: "ଅର୍ଥନୀତି", topics: ["Indian Economy"] },
  "indian-polity": {
    en: "Indian Polity",
    od: "ଭାରତୀୟ ରାଜନୀତି",
    topics: [
      "Borrowed Features of the Constitution",
      "President",
      "Vice President",
      "Parliament",
      "Lok Sabha",
      "Rajya Sabha",
      "Supreme Court",
      "High Court",
      "Governor",
      "Prime Minister",
      "Chief Minister",
      "Indian Constitution",
      "Fundamental Rights",
      "Fundamental Duties",
      "Directive Principles of State Policy",
      "Preamble",
    ],
  },
  geography: {
    en: "Geography",
    od: "ଭୂଗୋଳ",
    topics: [
      "Geographical Location of India",
      "Physical Features of India",
      "The Himalayan Mountains",
      "Northern Plains of India",
      "Peninsular Plateau",
      "Rivers of India",
      "Lakes, Waterfalls and Dams",
      "Climate of India",
      "Soils of India",
      "Natural Vegetation and Forests",
      "Wildlife and National Parks",
      "Agriculture of India",
      "Minerals of India",
      "Coastal Geography of India",
      { name: "Industries of India", extra: true },
      { name: "Population Geography", extra: true },
      { name: "Transport and Communication", extra: true },
      { name: "Important Geographical Superlatives", extra: true },
      { name: "World Geography Basics", extra: true },
      { name: "Odisha Geography", extra: true },
    ],
  },
};

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

(async () => {
  await mongoose.connect(process.env.MONGO_URI);

  for (const e of exams) await Exam.updateOne({ slug: e.slug }, { $set: e }, { upsert: true });

  for (const [s, info] of Object.entries(subjects)) {
    const subj = await Subject.findOneAndUpdate(
      { slug: s },
      info.practiceSetSize
        ? { $set: { slug: s, name: { en: info.en, od: info.od }, practiceSetSize: info.practiceSetSize } }
        : { $set: { slug: s, name: { en: info.en, od: info.od } }, $unset: { practiceSetSize: "" } }, // default sizes: Easy 50, Medium 40, Hard 20
      { upsert: true, new: true }
    );
    for (const [i, raw] of info.topics.entries()) {
      const t = typeof raw === "string" ? { name: raw } : raw;
      await Topic.updateOne(
        { subject: subj._id, slug: slug(t.name) },
        { $set: { subject: subj._id, slug: slug(t.name), name: { en: t.name, ...(t.od && { od: t.od }) }, order: i, extra: Boolean(t.extra) } },
        { upsert: true }
      );
    }
  }

  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    await User.updateOne(
      { email: ADMIN_EMAIL.toLowerCase() },
      {
        $set: { role: "admin" },
        $setOnInsert: { name: "Admin", email: ADMIN_EMAIL.toLowerCase(), password: await bcrypt.hash(ADMIN_PASSWORD, 10) },
      },
      { upsert: true }
    );
    console.log(`Admin ready: ${ADMIN_EMAIL}`);
  }

  console.log("Seed done");
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
