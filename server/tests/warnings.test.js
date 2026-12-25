// addWarning: counting, de-duplication and strict-mode auto-submit (models are mocked: no DB needed)
jest.mock("../src/models", () => ({ Attempt: {}, Test: {}, Question: {} }));
jest.mock("../src/services/progress.service", () => ({
  updateStreak: jest.fn(),
  recordDailyActivity: jest.fn(),
  updateTopicStats: jest.fn(),
  updateMistakes: jest.fn(),
}));

const { Attempt, Test, Question } = require("../src/models");
const service = require("../src/services/attempt.service");

const chain = (value) => ({ select: () => chain(value), lean: async () => value, populate: () => chain(value) });

function setup({ strictMode, maxWarnings = 3, existing = 0, duplicate = false }) {
  const attempt = {
    _id: "a1",
    user: "u1",
    test: "t1",
    status: "in_progress",
    startedAt: new Date(Date.now() - 60000),
    endsAt: new Date(Date.now() + 600000),
    answers: [],
    warnings: Array.from({ length: existing }, () => ({ kind: "tab_switch", at: new Date() })),
  };
  const finalized = { ...attempt, status: "auto_submitted" };
  Attempt.findOne = jest.fn(async () => attempt);
  Attempt.findById = jest.fn(async () => attempt);
  Attempt.findOneAndUpdate = jest.fn(async (filter, update) => {
    if (update.$push) {
      if (duplicate) return null;
      attempt.warnings.push(update.$push.warnings);
      return attempt;
    }
    return { ...finalized, ...update.$set };
  });
  Test.findById = jest.fn(() => chain({ strictMode, maxWarnings, sections: [], marking: { correct: 1, negative: 0.25 } }));
  Question.find = jest.fn(() => chain([]));
  return attempt;
}

const finalizeCalls = () => Attempt.findOneAndUpdate.mock.calls.filter(([, u]) => u.$set?.status);

describe("addWarning", () => {
  test("normal test: counts but never auto-submits", async () => {
    setup({ strictMode: false, existing: 5 });
    const r = await service.addWarning("u1", "a1", "tab_switch");
    expect(r).toMatchObject({ count: 6, strict: false, autoSubmitted: false });
    expect(finalizeCalls()).toHaveLength(0);
  });

  test("strict test below the limit keeps running", async () => {
    setup({ strictMode: true, maxWarnings: 3, existing: 1 });
    const r = await service.addWarning("u1", "a1", "looking_away");
    expect(r).toMatchObject({ count: 2, max: 3, strict: true, autoSubmitted: false });
    expect(finalizeCalls()).toHaveLength(0);
  });

  test("strict test auto-submits at the limit with reason 'warnings'", async () => {
    setup({ strictMode: true, maxWarnings: 3, existing: 2 });
    const r = await service.addWarning("u1", "a1", "no_face");
    expect(r).toMatchObject({ count: 3, autoSubmitted: true });
    const [[, update]] = finalizeCalls();
    expect(update.$set).toMatchObject({ status: "auto_submitted", endedReason: "warnings" });
  });

  test("same kind within a few seconds is not counted twice", async () => {
    setup({ strictMode: true, maxWarnings: 3, existing: 1, duplicate: true });
    const r = await service.addWarning("u1", "a1", "tab_switch");
    expect(r).toMatchObject({ count: 1, autoSubmitted: false });
  });

  test("finished attempt -> 409", async () => {
    const a = setup({ strictMode: true });
    a.status = "submitted";
    await expect(service.addWarning("u1", "a1", "tab_switch")).rejects.toMatchObject({ status: 409 });
  });
});
