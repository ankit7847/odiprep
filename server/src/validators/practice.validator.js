const { z } = require("zod");

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

const startPractice = z
  .object({
    exam: z.string().min(1).max(60), // exam slug
    topic: objectId,
    difficulty: z.enum(["easy", "medium", "hard"]),
    set: z.number().int().min(1).max(10), // Test 1 … Test 10
  })
  .strict();

const listSets = z.object({
  topic: objectId,
  difficulty: z.enum(["easy", "medium", "hard"]),
});

module.exports = { startPractice, listSets };
