const { z } = require("zod");

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

const startPractice = z
  .object({
    exam: z.string().min(1).max(60), // exam slug
    topic: objectId,
    difficulty: z.enum(["easy", "medium", "hard"]),
    count: z.union([z.literal(10), z.literal(20)]).optional(),
  })
  .strict();

module.exports = { startPractice };
