const { z } = require("zod");

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

const startPractice = z
  .object({
    exam: z.string().min(1).max(60), // exam slug
    topic: objectId,
    difficulty: z.enum(["easy", "medium", "hard"]),
    count: z.number().int().min(1).max(100).optional(), // 10, 20 or the whole level (max 100)
  })
  .strict();

module.exports = { startPractice };
