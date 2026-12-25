const asyncHandler = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const { Test } = require("../models");
const dailyQuiz = require("../services/dailyQuiz.service");

// GET /api/tests/:slug -> instructions page before starting (no questions here)
exports.getOne = asyncHandler(async (req, res) => {
  const test = await Test.findOne({ slug: req.params.slug, isPublished: true })
    .populate("exam", "name slug board")
    .populate("sections.subject", "name slug")
    .lean();
  if (!test) throw new ApiError(404, "Test not found");

  const sections = test.sections.map((s) => ({
    _id: s._id,
    title: s.title,
    subject: s.subject,
    questionCount: s.questions.length,
  }));

  res.json({
    success: true,
    data: {
      _id: test._id,
      title: test.title,
      slug: test.slug,
      type: test.type,
      year: test.year,
      exam: test.exam,
      durationMinutes: test.durationMinutes,
      marking: test.marking,
      strictMode: Boolean(test.strictMode),
      maxWarnings: test.maxWarnings || 3,
      totalQuestions: test.totalQuestions,
      totalMarks: test.totalMarks,
      sections,
    },
  });
});

// GET /api/tests/daily-quiz/today[?exam=<slug>]
// Today's quiz for each exam (made on first visit), with the student's attempt and the toppers
exports.dailyQuizToday = asyncHandler(async (req, res) => {
  const data = await dailyQuiz.today(req.user?._id, req.query.exam);
  res.json({ success: true, data });
});
