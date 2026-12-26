const ApiError = require("../utils/ApiError");

// validate(zodSchema) -> checks req.body, replaces it with the parsed (clean) value.
// validate(zodSchema, "query") -> checks req.query, puts the clean value in req.validQuery.
const validate = (schema, source = "body") => (req, res, next) => {
  const result = schema.safeParse(source === "query" ? req.query : req.body);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
    return next(new ApiError(400, details[0].message, details));
  }
  if (source === "query") req.validQuery = result.data;
  else req.body = result.data;
  next();
};

module.exports = validate;
