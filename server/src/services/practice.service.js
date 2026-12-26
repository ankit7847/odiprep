// Topic-wise practice: student picks subject → topic → level, then one of the numbered
// tests of that level (Easy 50, Medium 40, Hard 20 questions each).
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

// Fixed numbered sets per topic + level: Test 1, Test 2 … (same for every student).
// Questions are taken in upload order, so new uploads only add to the last set or make new sets.
const SET_SIZE = { easy: 50, medium: 40, hard: 20 };
const MAX_SETS = 10;

async function loadTopicLevel(examSlug, topicId) {
  const exam = await Exam.findOne({ slug: examSlug, isActive: true }).select("name slug marking").lean();
  if (!exam) throw new ApiError(404, "Exam not found");
  const topic = await Topic.findById(topicId).select("name slug subject").lean();
  if (!topic) throw new ApiError(404, "Topic not found");
  const subject = await Subject.findById(topic.subject).select("name practiceSetSize").lean();
  return { exam, topic, subject };
}

// Questions per test: the subject's own size if set (Polity uses 10), else the default
function sizeFor(subject, difficulty) {
  return subject?.practiceSetSize?.[difficulty] || SET_SIZE[difficulty];
}

async function chunks(exam, topic, difficulty, size) {
  const rows = await Question.find({ exam: exam._id, topic: topic._id, difficulty, status: "published" })
    .sort({ createdAt: 1, _id: 1 })
    .select("_id")
    .lean();
  const out = [];
  for (let i = 0; i < rows.length && out.length < MAX_SETS; i += size) out.push(rows.slice(i, i + size).map((r) => r._id));
  return out;
}

const minutesFor = (n, difficulty) => Math.max(5, Math.ceil((n * SECONDS_PER_QUESTION[difficulty]) / 60));

// List the sets of one topic + level, with this student's last result on each
async function sets(user, { exam: examSlug, topic: topicId, difficulty }) {
  const { exam, topic, subject } = await loadTopicLevel(examSlug, topicId);
  const parts = await chunks(exam, topic, difficulty, sizeFor(subject, difficulty));

  let byNo = new Map();
  if (user && parts.length) {
    const tests = await Test.find({ type: "practice", exam: exam._id, "practice.topic": topic._id, "practice.difficulty": difficulty, "practice.setNo": { $gte: 1 } })
      .select("_id slug practice.setNo")
      .lean();
    const attempts = await Attempt.find({ user: user._id, test: { $in: tests.map((t) => t._id) } })
      .sort({ startedAt: -1 })
      .select("test status result.score result.maxScore result.correct result.wrong")
      .lean();
    const latest = new Map(); // newest attempt per test (list is sorted newest first)
    attempts.forEach((a) => latest.has(String(a.test)) || latest.set(String(a.test), a));
    byNo = new Map(tests.map((t) => [t.practice.setNo, latest.get(String(t._id))]));
  }

  return {
    topic: { _id: topic._id, name: topic.name },
    difficulty,
    setSize: sizeFor(subject, difficulty),
    sets: parts.map((ids, i) => {
      const a = byNo.get(i + 1);
      return {
        no: i + 1,
        questions: ids.length,
        durationMinutes: minutesFor(ids.length, difficulty),
        attempt: a
          ? {
              _id: a._id,
              status: a.status,
              score: a.result?.score ?? null,
              maxScore: a.result?.maxScore ?? null,
              correct: a.result?.correct ?? null,
              wrong: a.result?.wrong ?? null,
            }
          : null,
      };
    }),
  };
}

// Open set N (creates or refreshes its Test) and return the slug to start it like any test
async function start(user, { exam: examSlug, topic: topicId, difficulty, set: setNo }) {
  const { exam, topic, subject } = await loadTopicLevel(examSlug, topicId);
  const parts = await chunks(exam, topic, difficulty, sizeFor(subject, difficulty));
  const ids = parts[setNo - 1];
  if (!ids || !ids.length) throw new ApiError(404, "This test is not ready yet. Try another one.");

  const level = difficulty[0].toUpperCase() + difficulty.slice(1);
  const key = { type: "practice", exam: exam._id, "practice.topic": topic._id, "practice.difficulty": difficulty, "practice.setNo": setNo };

  let test = await Test.findOne(key);
  if (!test) {
    test = await Test.create({
      title: `${topic.name.en} · ${level} · Test ${setNo}`,
      slug: `practice-${exam.slug}-${topic.slug || topic._id}-${difficulty}-${setNo}`,
      exam: exam._id,
      type: "practice",
      practice: { subject: topic.subject, topic: topic._id, difficulty, setNo },
      durationMinutes: minutesFor(ids.length, difficulty),
      marking: exam.marking || { correct: 1, negative: 0.25 },
      sections: [{ title: subject?.name?.en || "Practice", subject: topic.subject, questions: ids }],
      isPublished: true,
      publishedAt: new Date(),
      createdBy: user._id,
    });
  } else {
    // The last set grows when new questions are uploaded: keep it up to date (same section id)
    const current = test.sections[0].questions.map(String);
    if (current.length !== ids.length || current.some((q, i) => q !== String(ids[i]))) {
      test.sections[0].questions = ids;
      test.durationMinutes = minutesFor(ids.length, difficulty);
      await test.save();
    }
  }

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

module.exports = { catalog, sets, start, history, SET_SIZE };
