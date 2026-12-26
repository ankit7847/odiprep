// Topic-wise practice: student picks subject → topic → difficulty and gets a short set
// of random questions, made just for them. Unseen questions come first.
const crypto = require("crypto");
const { Exam, Subject, Topic, Question, Test, Attempt } = require("../models");
const ApiError = require("../utils/ApiError");

const SECONDS_PER_QUESTION = { easy: 45, medium: 60, hard: 90 };

// Subjects → topics with question counts by difficulty, for one exam
async function catalog(examSlug) {
  const exam = await Exam.findOne({ slug: examSlug, isActive: true }).select("name slug").lean();
  if (!exam) throw new ApiError(404, "Exam not found");

  const rows = await Question.aggregate([
    { $match: { exam: exam._id, status: "published", topic: { $ne: null } } },
    { $group: { _id: { subject: "$subject", topic: "$topic", difficulty: "$difficulty" }, n: { $sum: 1 } } },
  ]);
  if (!rows.length) return { exam, subjects: [] };

  const topicIds = [...new Set(rows.map((r) => String(r._id.topic)))];
  const subjectIds = [...new Set(rows.map((r) => String(r._id.subject)))];
  const [topics, subjects] = await Promise.all([
    Topic.find({ _id: { $in: topicIds } }).select("name slug order extra subject").lean(),
    Subject.find({ _id: { $in: subjectIds } }).select("name slug").lean(),
  ]);

  const counts = new Map(); // topicId -> { easy, medium, hard }
  rows.forEach(({ _id, n }) => {
    const k = String(_id.topic);
    const c = counts.get(k) || { easy: 0, medium: 0, hard: 0 };
    c[_id.difficulty || "medium"] += n;
    counts.set(k, c);
  });

  const bySubject = subjects
    .map((s) => {
      const list = topics
        .filter((t) => String(t.subject) === String(s._id))
        .map((t) => {
          const c = counts.get(String(t._id)) || { easy: 0, medium: 0, hard: 0 };
          return { _id: t._id, name: t.name, slug: t.slug, order: t.order || 0, extra: Boolean(t.extra), counts: { ...c, total: c.easy + c.medium + c.hard } };
        })
        // main syllabus first (in study order), extra topics last
        .sort((a, b) => Number(a.extra) - Number(b.extra) || a.order - b.order || a.slug.localeCompare(b.slug));
      return { _id: s._id, name: s.name, slug: s.slug, topics: list, total: list.reduce((n, t) => n + t.counts.total, 0) };
    })
    .filter((s) => s.topics.length)
    .sort((a, b) => b.total - a.total);

  return { exam, subjects: bySubject };
}

async function sample(match, size) {
  if (size <= 0) return [];
  const rows = await Question.aggregate([{ $match: match }, { $sample: { size } }, { $project: { _id: 1 } }]);
  return rows.map((r) => r._id);
}

// Make a practice set and return its slug (the student then starts it like any test)
async function start(user, { exam: examSlug, topic: topicId, difficulty, count = 10 }) {
  const exam = await Exam.findOne({ slug: examSlug, isActive: true }).select("name slug marking").lean();
  if (!exam) throw new ApiError(404, "Exam not found");
  const topic = await Topic.findById(topicId).select("name subject").lean();
  if (!topic) throw new ApiError(404, "Topic not found");
  const subject = await Subject.findById(topic.subject).select("name").lean();

  // Questions this student already saw in earlier practice sets of this topic
  const earlier = await Test.find({ type: "practice", "practice.user": user._id, "practice.topic": topic._id })
    .select("sections.questions")
    .lean();
  const seen = earlier.flatMap((t) => t.sections.flatMap((s) => s.questions));

  const base = { exam: exam._id, topic: topic._id, difficulty, status: "published" };
  let ids = await sample({ ...base, _id: { $nin: seen } }, count);
  if (ids.length < count) ids = ids.concat(await sample({ ...base, _id: { $nin: ids } }, count - ids.length)); // all seen: repeat some
  if (!ids.length) throw new ApiError(404, "No questions at this level yet. Try another level.");

  const level = difficulty[0].toUpperCase() + difficulty.slice(1);
  const test = await Test.create({
    title: `${topic.name.en} · ${level}`,
    slug: `practice-${crypto.randomBytes(6).toString("hex")}`,
    exam: exam._id,
    type: "practice",
    practice: { user: user._id, subject: topic.subject, topic: topic._id, difficulty },
    durationMinutes: Math.max(5, Math.ceil((ids.length * SECONDS_PER_QUESTION[difficulty]) / 60)),
    marking: exam.marking || { correct: 1, negative: 0.25 },
    sections: [{ title: subject?.name?.en || "Practice", subject: topic.subject, questions: ids }],
    isPublished: true,
    publishedAt: new Date(),
    createdBy: user._id,
  });

  return { slug: test.slug, totalQuestions: ids.length, durationMinutes: test.durationMinutes };
}

// Student's recent practice sets with scores (for "continue / review")
async function history(userId, examSlug, limit = 10) {
  const exam = await Exam.findOne({ slug: examSlug }).select("_id").lean();
  if (!exam) return [];
  const tests = await Test.find({ type: "practice", exam: exam._id, "practice.user": userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .select("title slug practice.difficulty totalQuestions createdAt")
    .lean();
  const attempts = await Attempt.find({ user: userId, test: { $in: tests.map((t) => t._id) } })
    .select("test status result.score result.maxScore")
    .lean();
  const byTest = new Map(attempts.map((a) => [String(a.test), a]));
  return tests.map((t) => {
    const a = byTest.get(String(t._id));
    return {
      title: t.title,
      slug: t.slug,
      difficulty: t.practice?.difficulty,
      totalQuestions: t.totalQuestions,
      createdAt: t.createdAt,
      attempt: a ? { _id: a._id, status: a.status, score: a.result?.score ?? null, maxScore: a.result?.maxScore ?? null } : null,
    };
  });
}

module.exports = { catalog, start, history };
