// Daily Quiz: one short quiz per exam per day (IST), made automatically the first time
// anyone opens the Daily Quiz page that day. An admin can still make one by hand:
// any published daily_quiz test of that exam whose slug ends with today's date wins.
const { Exam, Subject, Test, Question, Attempt } = require("../models");
const { istDate } = require("../utils/date");

// 25 questions, mixed across the B.Ed sections. If a section has too few questions,
// the quiz is topped up from any other subject of the exam.
const QUIZ_MIX = [
  { title: "English", subjects: ["english"], count: 4 },
  { title: "Odia", subjects: ["odia"], count: 3 },
  { title: "Teaching Aptitude", subjects: ["teaching-aptitude"], count: 4 },
  { title: "Education & General Awareness", subjects: ["education", "general-studies"], count: 4 },
  { title: "Reasoning", subjects: ["reasoning"], count: 3 },
  { title: "History & Political Science", subjects: ["history", "indian-polity"], count: 4 },
  { title: "Geography & Economics", subjects: ["geography", "economics"], count: 3 },
];
const QUIZ_SIZE = QUIZ_MIX.reduce((n, m) => n + m.count, 0); // 25
const QUIZ_MINUTES = 25;
const MIN_QUESTIONS = 5; // below this the exam has no quiz yet
const FRESH_DAYS = 30; // avoid repeating questions used in the last 30 daily quizzes

const FINISHED = ["submitted", "auto_submitted"];

const sample = (match, size) =>
  size > 0 ? Question.aggregate([{ $match: match }, { $sample: { size } }, { $project: { _id: 1 } }]) : [];

// Returns [{ title, questions: [ids] }] — one section per part of the mix
async function pickQuestions(examId) {
  // Questions used by recent daily quizzes of this exam
  const recent = await Test.find({ exam: examId, type: "daily_quiz" })
    .sort({ createdAt: -1 })
    .limit(FRESH_DAYS)
    .select("sections.questions")
    .lean();
  const used = recent.flatMap((t) => t.sections.flatMap((s) => s.questions));

  const slugs = [...new Set(QUIZ_MIX.flatMap((m) => m.subjects))];
  const subjects = await Subject.find({ slug: { $in: slugs } }).select("_id slug").lean();
  const idOf = Object.fromEntries(subjects.map((s) => [s.slug, s._id]));

  const base = { exam: examId, status: "published" };
  const taken = [];
  const sections = [];
  for (const part of QUIZ_MIX) {
    const subj = part.subjects.map((s) => idOf[s]).filter(Boolean);
    let got = [];
    if (subj.length) {
      got = await sample({ ...base, subject: { $in: subj }, _id: { $nin: [...used, ...taken] } }, part.count);
      if (got.length < part.count) // small bank: allow questions from older quizzes
        got = got.concat(await sample({ ...base, subject: { $in: subj }, _id: { $nin: [...taken, ...got.map((q) => q._id)] } }, part.count - got.length));
    }
    got.forEach((q) => taken.push(q._id));
    sections.push({ title: part.title, subject: subj[0], questions: got.map((q) => q._id), want: part.count });
  }

  // Top up missing questions from any subject, so the quiz always has 25 if the bank allows
  let missing = QUIZ_SIZE - taken.length;
  if (missing > 0) {
    let extra = await sample({ ...base, _id: { $nin: [...used, ...taken] } }, missing);
    if (extra.length < missing) extra = extra.concat(await sample({ ...base, _id: { $nin: [...taken, ...extra.map((q) => q._id)] } }, missing - extra.length));
    if (extra.length) sections.push({ title: "Mixed", questions: extra.map((q) => q._id) });
  }
  return sections.filter((s) => s.questions.length).map(({ want, ...s }) => s);
}

async function createQuiz(exam, date, slug) {
  const sections = await pickQuestions(exam._id);
  if (sections.reduce((n, s) => n + s.questions.length, 0) < MIN_QUESTIONS) return null;

  const [y, m, d] = date.split("-");
  const test = new Test({
    title: `${exam.name} · Daily Quiz · ${d}/${m}/${y}`,
    slug,
    exam: exam._id,
    type: "daily_quiz",
    durationMinutes: QUIZ_MINUTES,
    marking: exam.marking || { correct: 1, negative: 0.25 },
    sections,
    isPublished: true,
    publishedAt: new Date(),
  });
  try {
    await test.save();
    return test.toObject();
  } catch (err) {
    if (err.code === 11000) return Test.findOne({ slug }).lean(); // another request made it first
    throw err;
  }
}

async function getOrCreateToday(exam, date = istDate()) {
  const manual = await Test.findOne({
    exam: exam._id,
    type: "daily_quiz",
    isPublished: true,
    slug: new RegExp(`${date}$`),
  }).lean();
  if (manual) return manual;
  return createQuiz(exam, date, `daily-${exam.slug}-${date}`);
}

async function toppers(testId, limit = 3) {
  const rows = await Attempt.find({ test: testId, status: { $in: FINISHED } })
    .sort({ "result.score": -1, "result.timeTakenSec": 1 })
    .limit(limit)
    .select("user result.score result.timeTakenSec")
    .populate("user", "name")
    .lean();
  return rows.map((r) => ({
    name: (r.user?.name || "Student").split(" ")[0], // first name only
    score: r.result.score,
    timeTakenSec: r.result.timeTakenSec,
  }));
}

async function myStatus(userId, testId) {
  if (!userId) return null;
  const a = await Attempt.findOne({ user: userId, test: testId })
    .sort({ createdAt: 1 }) // first attempt counts
    .select("status result.score result.maxScore")
    .lean();
  if (!a) return null;
  return {
    attemptId: a._id,
    status: a.status,
    score: a.result?.score ?? null,
    maxScore: a.result?.maxScore ?? null,
  };
}

// Today's quiz for every active exam (or one exam), with the student's status and the toppers
async function today(userId, examSlug) {
  const date = istDate();
  const filter = { isActive: true, ...(examSlug && { slug: examSlug }) };
  const exams = await Exam.find(filter).sort({ order: 1, name: 1 }).select("name slug board marking").lean();

  const items = await Promise.all(
    exams.map(async (exam) => {
      const quiz = await getOrCreateToday(exam, date);
      if (!quiz) return { exam: { _id: exam._id, name: exam.name, slug: exam.slug, board: exam.board }, quiz: null };
      const [mine, top, players] = await Promise.all([
        myStatus(userId, quiz._id),
        toppers(quiz._id),
        Attempt.countDocuments({ test: quiz._id, status: { $in: FINISHED } }),
      ]);
      return {
        exam: { _id: exam._id, name: exam.name, slug: exam.slug, board: exam.board },
        quiz: {
          _id: quiz._id,
          title: quiz.title,
          slug: quiz.slug,
          durationMinutes: quiz.durationMinutes,
          totalQuestions: quiz.totalQuestions,
          marking: quiz.marking,
        },
        mine,
        toppers: top,
        players,
      };
    })
  );

  // Next quiz starts at 12 AM IST
  const now = Date.now();
  const istNow = now + 5.5 * 3600 * 1000;
  const nextMidnightIst = Math.ceil(istNow / 86400000) * 86400000 - 5.5 * 3600 * 1000;

  return { date, nextQuizAt: new Date(nextMidnightIst), items };
}

module.exports = { today, getOrCreateToday, pickQuestions, QUIZ_SIZE, QUIZ_MIX };
