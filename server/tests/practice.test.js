// Topic-wise practice service with mocked models (no DB needed)
jest.mock("../src/models", () => ({ Exam: {}, Subject: {}, Topic: {}, Question: {}, Test: {}, Attempt: {} }));
const { Exam, Subject, Topic, Question, Test } = require("../src/models");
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

describe("practice start", () => {
  function setup({ pool = 30, seen = [] } = {}) {
    Exam.findOne = () => chain(exam);
    Topic.findById = () => chain({ _id: "t1", name: { en: "Rivers of India" }, subject: "s1" });
    Subject.findById = () => chain({ name: { en: "Geography" } });
    Test.find = () => chain(seen.length ? [{ sections: [{ questions: seen }] }] : []);
    Question.aggregate = jest.fn(async (pipe) => {
      const m = pipe[0].$match;
      const size = pipe[1].$sample.size;
      const nin = (m._id?.$nin || []).map(String);
      return Array.from({ length: pool }, (_, i) => `q${i}`)
        .filter((id) => !nin.includes(id))
        .slice(0, size)
        .map((_id) => ({ _id }));
    });
    Test.create = jest.fn(async (doc) => ({ ...doc }));
  }

  test("makes a 10-question practice set for the student with level timing", async () => {
    setup();
    const r = await svc.start({ _id: "u1" }, { exam: "bed-entrance", topic: "t1", difficulty: "hard" });
    const doc = Test.create.mock.calls[0][0];
    expect(r.totalQuestions).toBe(10);
    expect(doc.type).toBe("practice");
    expect(doc.title).toBe("Rivers of India · Hard");
    expect(doc.practice).toMatchObject({ user: "u1", topic: "t1", difficulty: "hard" });
    expect(doc.durationMinutes).toBe(15); // 10 × 90 s
    expect(doc.slug).toMatch(/^practice-[a-f0-9]{12}$/);
  });

  test("unseen questions first, then repeats when the pool runs out", async () => {
    setup({ pool: 12, seen: ["q0", "q1", "q2", "q3", "q4", "q5", "q6", "q7"] });
    await svc.start({ _id: "u1" }, { exam: "bed-entrance", topic: "t1", difficulty: "easy" });
    const qs = Test.create.mock.calls[0][0].sections[0].questions;
    expect(qs.slice(0, 4)).toEqual(["q8", "q9", "q10", "q11"]);
    expect(qs).toHaveLength(10);
    expect(new Set(qs).size).toBe(10);
  });

  test("no questions at that level -> 404", async () => {
    setup({ pool: 0 });
    await expect(svc.start({ _id: "u1" }, { exam: "bed-entrance", topic: "t1", difficulty: "medium" })).rejects.toMatchObject({ status: 404 });
  });

  test("validator accepts 1–100 questions and the three levels", () => {
    const ok = { exam: "bed-entrance", topic: "507f1f77bcf86cd799439011", difficulty: "easy", count: 20 };
    expect(validator.startPractice.safeParse(ok).success).toBe(true);
    expect(validator.startPractice.safeParse({ ...ok, count: 50 }).success).toBe(true);
    expect(validator.startPractice.safeParse({ ...ok, count: 150 }).success).toBe(false);
    expect(validator.startPractice.safeParse({ ...ok, difficulty: "expert" }).success).toBe(false);
  });
});
