// Daily quiz service with mocked models (no DB needed)
jest.mock("../src/models", () => {
  function Test(doc) {
    Object.assign(this, doc);
    this.save = async () => {
      if (Test.failSave) throw Object.assign(new Error("dup"), { code: 11000 });
      this.totalQuestions = this.sections.reduce((n, x) => n + x.questions.length, 0);
      Test.saved.push(this);
    };
    this.toObject = () => ({ ...this, _id: "t-new" });
  }
  Test.saved = [];
  return { Exam: {}, Subject: {}, Test, Question: {}, Attempt: {} };
});
const { Exam, Subject, Test, Question, Attempt } = require("../src/models");
const svc = require("../src/services/dailyQuiz.service");

const chain = (v) => {
  const c = { sort: () => c, limit: () => c, select: () => c, populate: () => c, lean: async () => v };
  return c;
};
const exam = { _id: "e1", name: "OSSSC RI", slug: "osssc-ri", marking: { correct: 1, negative: 0.25 } };

const SLUGS = ["english", "odia", "teaching-aptitude", "education", "general-studies", "reasoning", "history", "indian-polity", "geography", "economics"];
const allQs = (q) => q.sections.flatMap((x) => x.questions.map(String));

// bank questions per subject (q-<subject>-<i>); `only` limits which subjects have questions
function setup({ bank = 50, only = SLUGS, manual = null, recent = [], existingBySlug = null } = {}) {
  Test.saved = [];
  Test.failSave = false;
  Exam.find = jest.fn(() => chain([exam]));
  Test.findOne = jest.fn((f) => chain(f.slug instanceof RegExp ? manual : existingBySlug));
  Test.find = jest.fn(() => chain(recent));
  Subject.find = jest.fn(() => chain(SLUGS.map((slug) => ({ _id: slug, slug }))));
  const all = only.flatMap((sub) => Array.from({ length: bank }, (_, i) => ({ _id: `q-${sub}-${i}`, subject: sub })));
  Question.aggregate = jest.fn(async (pipe) => {
    const m = pipe[0].$match;
    const size = pipe.find((x) => x.$sample).$sample.size;
    const nin = m._id.$nin.map(String);
    const pool = all.filter((q) => !nin.includes(q._id) && (!m.subject || m.subject.$in.includes(q.subject)));
    return pool.slice(0, size).map(({ _id }) => ({ _id }));
  });
  Attempt.findOne = jest.fn(() => chain(null));
  Attempt.find = jest.fn(() => chain([]));
  Attempt.countDocuments = jest.fn(async () => 0);
}

describe("daily quiz", () => {
  test("makes a published 25-question, 25-minute quiz mixed across the 7 sections", async () => {
    setup();
    const q = await svc.getOrCreateToday(exam, "2026-12-25");
    expect(q.slug).toBe("daily-osssc-ri-2026-12-25");
    expect(q.isPublished).toBe(true);
    expect(q.durationMinutes).toBe(25);
    expect(q.sections.map((x) => [x.title, x.questions.length])).toEqual([
      ["English", 4],
      ["Odia", 3],
      ["Teaching Aptitude", 4],
      ["Education & General Awareness", 4],
      ["Reasoning", 3],
      ["History & Political Science", 4],
      ["Geography & Economics", 3],
    ]);
    expect(new Set(allQs(q)).size).toBe(25);
    expect(q.title).toBe("OSSSC RI · Daily Quiz · 25/12/2026");
  });

  test("uses an admin-made quiz for today if there is one", async () => {
    setup({ manual: { _id: "m1", slug: "my-quiz-2026-12-25" } });
    const q = await svc.getOrCreateToday(exam, "2026-12-25");
    expect(q._id).toBe("m1");
    expect(Test.saved).toHaveLength(0);
  });

  test("a section with no questions is filled from other subjects, still 25", async () => {
    setup({ only: ["english", "geography", "indian-polity"] });
    const q = await svc.getOrCreateToday(exam, "2026-12-25");
    expect(allQs(q)).toHaveLength(25);
    expect(q.sections.map((x) => x.title)).toEqual(["English", "History & Political Science", "Geography & Economics", "Mixed"]);
    expect(new Set(allQs(q)).size).toBe(25);
  });

  test("skips questions used in recent quizzes when it can", async () => {
    setup({ bank: 6, only: ["english"], recent: [{ sections: [{ questions: ["q-english-0", "q-english-1"] }] }] });
    const q = await svc.getOrCreateToday(exam, "2026-12-25");
    expect(q.sections[0].questions.map(String)).toEqual(["q-english-2", "q-english-3", "q-english-4", "q-english-5"]);
    expect(allQs(q)).toHaveLength(6); // whole bank, fresh ones first
  });

  test("no quiz when the exam has fewer than 5 questions", async () => {
    setup({ bank: 3, only: ["english"] });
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
