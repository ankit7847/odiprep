const asyncHandler = require("../utils/asyncHandler");
const service = require("../services/practice.service");

// GET /api/practice/:exam  — subjects and topics with question counts
exports.catalog = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await service.catalog(req.params.exam) });
});

// GET /api/practice/:exam/sets?topic=&difficulty=  — Test 1, Test 2 … with my last result
exports.sets = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await service.sets(req.user, { ...req.validQuery, exam: req.params.exam }) });
});

// POST /api/practice/start  { exam, topic, difficulty, set }
exports.start = asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await service.start(req.user, req.body) });
});

// GET /api/practice/:exam/history — my recent practice sets
exports.history = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await service.history(req.user._id, req.params.exam) });
});
