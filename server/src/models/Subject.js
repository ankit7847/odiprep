const mongoose = require("mongoose");
const { localizedText } = require("./shared");

// Shared across exams: "Odisha GK", "Reasoning", "Arithmetic", "English"
const subjectSchema = new mongoose.Schema(
  {
    name: localizedText(),
    slug: { type: String, required: true, unique: true, lowercase: true },
    // Questions per numbered practice test for this subject (default Easy 50, Medium 40, Hard 20)
    practiceSetSize: { easy: Number, medium: Number, hard: Number },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Subject", subjectSchema);
