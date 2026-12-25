// Daily Quiz: one short quiz per exam per day (IST), made automatically the first time
// anyone opens the Daily Quiz page that day. An admin can still make one by hand:
// any published daily_quiz test of that exam whose slug ends with today's date wins.
const { Exam, Test, Question, Attempt } = require("../models");
const { istDate } = require("../utils/date");

const QUIZ_SIZE = 10;
const QUIZ_MINUTES = 10;
const MIN_QUESTIONS = 5; // below this the exam has no quiz yet
const FRESH_DAYS = 30; // avoid repeating questions used in the last 30 daily quizzes

const FINISHED = ["submitted", "auto_submitted"];

async function pickQuestions(examId) {
  // Questions used by recent daily quizzes of this exam
  const recent = await Test.find({ exam: examId, type: "daily_quiz" })
    .sort({ createdAt: -1 })
    .limit(FRESH_DAYS)
    .select("sections.questions")
    .lean();
  const used = recent.flatMap((t) => t.sections.flatMap((s) => s.questions));

  const base = { exam: examId, status: "published" };
  let picked = await Question.aggregate([
    { $match: { ...base, _id: { $nin: used } } },
    { $sample: { size: QUIZ_SIZE } },
    { $project: { _id: 1, subject: 1 } },
  ]);
  if (picked.length < QUIZ_SIZE) {
    // Small question bank: top up with already-used questions
    const more = await Question.aggregate([
      { $match: { ...base, _id: { $nin: picked.map((q) => q._id) } } },
      { $sample: { size: QUIZ_SIZE - picked.length } },
      { $project: { _id: 1, subject: 1 } },
    ]);
    picked = picked.concat(more);
  }
  return picked;
}

async function createQuiz(exam, date, slug) {
  const picked = await pickQuestions(exam._id);
  if (picked.length < MIN_QUESTIONS) return null;

  const [y, m, d] = date.split("-");
  const test = new Test({
    title: `${exam.name} · Daily Quiz · ${d}/${m}/${y}`,
    slug,
    exam: exam._id,
    type: "daily_quiz",
    durationMinutes: QUIZ_MINUTES,
    marking: exam.marking || { correct: 1, negative: 0.25 },
    sections: [{ title: "Daily Quiz", questions: picked.map((q) => q._id) }],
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

module.exports = { today, getOrCreateToday, pickQuestions, QUIZ_SIZE };
