const router = require("express").Router();
const ctrl = require("../controllers/practice.controller");
const validate = require("../middlewares/validate");
const { auth, optionalAuth } = require("../middlewares/auth");
const v = require("../validators/practice.validator");

router.post("/start", auth, validate(v.startPractice), ctrl.start);
router.get("/:exam/history", auth, ctrl.history);
router.get("/:exam/sets", optionalAuth, validate(v.listSets, "query"), ctrl.sets);
router.get("/:exam", ctrl.catalog);

module.exports = router;
