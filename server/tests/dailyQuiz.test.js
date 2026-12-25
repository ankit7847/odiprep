// Daily quiz service with mocked models (no DB needed)
jest.mock("../src/models", () => {
  function Test(doc) {
    Object.assign(this, doc);
    this.save = async () => {
      if (Test.failSave) throw Object.assign(new Error("dup"), { code: 11000 });
      this.totalQuestions = this.sections[0].questions.length;
      Test.saved.push(this);
    };
    this.toObject = () => ({ ...this, _id: "t-new" });
  }
  Test.saved = [];
  return { Exam: {}, Test, Question: {}, Attempt: {} };
});
const { Exam, Test, Question, Attempt } = require("../src/models");
const svc = require("../src/services/dailyQuiz.service");

const chain = (v) => {
  const c = { sort: () => c, limit: () => c, select: () => c, populate: () => c, lean: async () => v };
  return c;
};
const exam = { _id: "e1", name: "OSSSC RI", slug: "osssc-ri", marking: { correct: 1, negative: 0.25 } };

function setup({ bank = 50, manual = null, recent = [], existingBySlug = null } = {}) {
  Test.saved = [];
  Test.failSave = false;
  Exam.find = jest.fn(() => chain([exam]));
  Test.findOne = jest.fn((f) => chain(f.slug instanceof RegExp ? manual : existingBySlug));
  Test.find = jest.fn(() => chain(recent));
  Question.aggregate = jest.fn(async (pipe) => {
    const size = pipe.find((s) => s.$sample).$sample.size;
    const nin = pipe[0].$match._id.$nin.map(String);
    const pool = Array.from({ length: bank }, (_, i) => `q${i}`).filter((id) => !nin.includes(id));
    return pool.slice(0, size).map((_id) => ({ _id }));
  });
  Attempt.findOne = jest.fn(() => chain(null));
  Attempt.find = jest.fn(() => chain([]));
  Attempt.countDocuments = jest.fn(async () => 0);
}

describe("daily quiz", () => {
  test("makes a published 10-question, 10-minute quiz with a dated slug", async () => {
    setup();
    const q = await svc.getOrCreateToday(exam, "2026-12-25");
    expect(q.slug).toBe("daily-osssc-ri-2026-12-25");
    expect(q.type).toBe("daily_quiz");
    expect(q.isPublished).toBe(true);
    expect(q.durationMinutes).toBe(10);
    expect(q.sections[0].questions).toHaveLength(10);
    expect(q.title).toBe("OSSSC RI · Daily Quiz · 25/12/2026");
  });

  test("uses an admin-made quiz for today if there is one", async () => {
    setup({ manual: { _id: "m1", slug: "my-quiz-2026-12-25" } });
    const q = await svc.getOrCreateToday(exam, "2026-12-25");
    expect(q._id).toBe("m1");
    expect(Test.saved).toHaveLength(0);
  });

  test("skips questions used in recent quizzes, tops up when the bank is small", async () => {
    setup({ bank: 14, recent: [{ sections: [{ questions: ["q0", "q1", "q2", "q3", "q4", "q5", "q6", "q7"] }] }] });
    const q = await svc.getOrCreateToday(exam, "2026-12-25");
    const qs = q.sections[0].questions.map(String);
    expect(qs).toHaveLength(10);
    expect(qs.slice(0, 6)).toEqual(["q8", "q9", "q10", "q11", "q12", "q13"]); // fresh ones first
    expect(new Set(qs).size).toBe(10);
  });

  test("no quiz when the exam has fewer than 5 questions", async () => {
    setup({ bank: 3 });
    expect(await svc.getOrCreateToday(exam, "2026-12-25")).toBeNull();
  });

  test("if two visitors create it at once, the second reads the saved one", async () => {
    setup({ existingBySlug: { _id: "t-first", slug: "daily-osssc-ri-2026-12-25" } });
    Test.failSave = true;
    const q = await svc.getOrCreateToday(exam, "2026-12-25");
    expect(q._id).toBe("t-first");
  });

  test("today() returns items with my status, toppers and next quiz time at 12 AM IST", async () => {
    setup();
    Attempt.find = jest.fn(() => chain([{ user: { name: "Ankit Rathore" }, result: { score: 9, timeTakenSec: 200 } }]));
    Attempt.countDocuments = jest.fn(async () => 1);
    const data = await svc.today(null);
    expect(data.items).toHaveLength(1);
    expect(data.items[0].toppers[0]).toEqual({ name: "Ankit", score: 9, timeTakenSec: 200 });
    expect(data.items[0].mine).toBeNull();
    const next = new Date(data.nextQuizAt);
    expect(next.getUTCHours()).toBe(18);
    expect(next.getUTCMinutes()).toBe(30);
    expect(next.getTime()).toBeGreaterThan(Date.now());
  });
});
