// Topic-wise practice service with mocked models (no DB needed)
jest.mock("../src/models", () => ({ Exam: {}, Subject: {}, Topic: {}, Question: {}, Test: {}, Attempt: {} }));
const { Exam, Subject, Topic, Question, Test, Attempt } = require("../src/models");
const svc = require("../src/services/practice.service");
const validator = require("../src/validators/practice.validator");

const chain = (v) => {
  const c = { select: () => c, sort: () => c, limit: () => c, lean: async () => v };
  return c;
};
const exam = { _id: "e1", name: "B.Ed Entrance", slug: "bed-entrance", marking: { correct: 1, negative: 0.25 } };

describe("practice catalog", () => {
  test("groups counts by topic and lists extra topics last", async () => {
    Exam.findOne = () => chain(exam);
    Question.aggregate = async () => [
      { _id: { subject: "s1", topic: "t1", difficulty: "easy" }, n: 50 },
      { _id: { subject: "s1", topic: "t1", difficulty: "hard" }, n: 10 },
      { _id: { subject: "s1", topic: "t2", difficulty: "medium" }, n: 25 },
      { _id: { subject: "s1", topic: "t3", difficulty: "easy" }, n: 5 },
    ];
    Topic.find = () =>
      chain([
        { _id: "t3", name: { en: "Odisha Geography" }, slug: "odisha-geography", order: 19, extra: true, subject: "s1" },
        { _id: "t2", name: { en: "Physical Features" }, slug: "physical", order: 1, subject: "s1" },
        { _id: "t1", name: { en: "Location" }, slug: "location", order: 0, subject: "s1" },
      ]);
    Subject.find = () => chain([{ _id: "s1", name: { en: "Geography" }, slug: "geography" }]);
    const data = await svc.catalog("bed-entrance");
    const topics = data.subjects[0].topics;
    expect(topics.map((t) => t.slug)).toEqual(["location", "physical", "odisha-geography"]);
    expect(topics[0].counts).toEqual({ easy: 50, medium: 0, hard: 10, total: 60 });
    expect(data.subjects[0].total).toBe(90);
  });

  test("unknown exam -> 404", async () => {
    Exam.findOne = () => chain(null);
    await expect(svc.catalog("nope")).rejects.toMatchObject({ status: 404 });
  });
});

describe("practice sets", () => {
  const ids = (n) => Array.from({ length: n }, (_, i) => ({ _id: `q${i}` }));
  function setup({ pool = 120, tests = [], attempts = [], existing = null, subject = { name: { en: "Geography" } } } = {}) {
    Exam.findOne = () => chain(exam);
    Topic.findById = () => chain({ _id: "t1", name: { en: "Rivers of India" }, slug: "rivers-of-india", subject: "s1" });
    Subject.findById = () => chain(subject);
    Question.find = jest.fn(() => chain(ids(pool)));
    Test.find = () => chain(tests);
    Attempt.find = () => chain(attempts);
    Test.findOne = jest.fn(async () => existing);
    Test.create = jest.fn(async (doc) => ({ ...doc }));
  }

  test("splits a level into numbered tests: easy 50, medium 40, hard 20", async () => {
    setup({ pool: 120 });
    const easy = await svc.sets(null, { exam: "bed-entrance", topic: "t1", difficulty: "easy" });
    expect(easy.sets.map((s) => s.questions)).toEqual([50, 50, 20]);
    const med = await svc.sets(null, { exam: "bed-entrance", topic: "t1", difficulty: "medium" });
    expect(med.sets.map((s) => s.questions)).toEqual([40, 40, 40]);
    const hard = await svc.sets(null, { exam: "bed-entrance", topic: "t1", difficulty: "hard" });
    expect(hard.sets).toHaveLength(6);
    expect(hard.sets[0]).toMatchObject({ no: 1, questions: 20, durationMinutes: 30, attempt: null });
  });

  test("a subject can use its own test size (Polity: 10 per test)", async () => {
    setup({ pool: 37, subject: { name: { en: "Indian Polity" }, practiceSetSize: { easy: 10, medium: 10, hard: 10 } } });
    const r = await svc.sets(null, { exam: "bed-entrance", topic: "t1", difficulty: "easy" });
    expect(r.setSize).toBe(10);
    expect(r.sets.map((s) => s.questions)).toEqual([10, 10, 10, 7]);
  });

  test("never more than 10 tests per level", async () => {
    setup({ pool: 900 });
    const r = await svc.sets(null, { exam: "bed-entrance", topic: "t1", difficulty: "hard" });
    expect(r.sets).toHaveLength(10);
  });

  test("shows the student's latest result on each test", async () => {
    setup({
      pool: 60,
      tests: [{ _id: "T1", practice: { setNo: 1 } }],
      attempts: [{ _id: "A2", test: "T1", status: "submitted", result: { score: 41, maxScore: 50, correct: 42, wrong: 4 } }],
    });
    const r = await svc.sets({ _id: "u1" }, { exam: "bed-entrance", topic: "t1", difficulty: "easy" });
    expect(r.sets[0].attempt).toMatchObject({ _id: "A2", status: "submitted", score: 41, maxScore: 50 });
    expect(r.sets[1].attempt).toBeNull();
  });

  test("start makes the shared Test for that set once", async () => {
    setup({ pool: 120 });
    const r = await svc.start({ _id: "u1" }, { exam: "bed-entrance", topic: "t1", difficulty: "easy", set: 2 });
    const doc = Test.create.mock.calls[0][0];
    expect(r).toMatchObject({ slug: "practice-bed-entrance-rivers-of-india-easy-2", totalQuestions: 50 });
    expect(doc.title).toBe("Rivers of India · Easy · Test 2");
    expect(doc.practice).toMatchObject({ topic: "t1", difficulty: "easy", setNo: 2 });
    expect(doc.practice.user).toBeUndefined();
    expect(doc.sections[0].questions[0]).toBe("q50");
  });

  test("start refreshes the last set when new questions were added", async () => {
    const save = jest.fn();
    const existing = { slug: "s", durationMinutes: 5, sections: [{ questions: ["q50", "q51"] }], save };
    setup({ pool: 70, existing });
    const r = await svc.start({ _id: "u1" }, { exam: "bed-entrance", topic: "t1", difficulty: "easy", set: 2 });
    expect(save).toHaveBeenCalled();
    expect(r.totalQuestions).toBe(20);
    expect(Test.create).not.toHaveBeenCalled();
  });

  test("a set that does not exist -> 404", async () => {
    setup({ pool: 30 });
    await expect(svc.start({ _id: "u1" }, { exam: "bed-entrance", topic: "t1", difficulty: "easy", set: 2 })).rejects.toMatchObject({ status: 404 });
  });

  test("validator needs a set number 1–10", () => {
    const ok = { exam: "bed-entrance", topic: "507f1f77bcf86cd799439011", difficulty: "easy", set: 1 };
    expect(validator.startPractice.safeParse(ok).success).toBe(true);
    expect(validator.startPractice.safeParse({ ...ok, set: 11 }).success).toBe(false);
    expect(validator.startPractice.safeParse({ ...ok, set: undefined }).success).toBe(false);
    expect(validator.startPractice.safeParse({ ...ok, difficulty: "expert" }).success).toBe(false);
    expect(validator.listSets.safeParse({ topic: ok.topic, difficulty: "hard" }).success).toBe(true);
  });
});
